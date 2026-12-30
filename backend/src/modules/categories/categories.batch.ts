// Deleting several categories at once, and putting them back (Undo). Writes that lock rows lock categories before
// subscriptions (and subscriptions in feed order), so two can't deadlock.

import { and, eq, gte, inArray, isNull, ne, sql } from 'drizzle-orm';
import {
    MAX_CATEGORIES,
    MAX_UNDO_ENTRIES,
    slugify,
    type CategoriesUndo,
    type Category,
    type CategoryUndo,
    type DeleteCategoriesResponse,
    type RestoreCategoriesResponse,
} from '@frontpage/shared';
import type { Database, Transaction } from '../../db';
import { isFreeSlug, pickFreeSlug } from '../../lib/slug';
import { restoredPinPositions } from '../pins/pins.queries';
import { subscriptions } from '../subscriptions/subscriptions.schema';
import { categoryNotFoundError, takeLibraryLock } from './categories.queries';
import { categories } from './categories.schema';
import { CATEGORY_COLUMNS, categoryLimitError, takenCategorySlugs } from './categories.service';

/** How one entry of a restore went: back now, back already (a repeated restore), or why it can't come back. */
type RestoreOutcome = 'restored' | 'already_restored' | RestoreCategoriesResponse['failed'][number]['code'];

/**
 * Deletes several of the reader's categories, all or none; their feeds move to Uncategorized.
 *
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param ids - The category ids.
 * @returns What {@link restoreCategories} needs to undo it (null past MAX_UNDO_ENTRIES feeds in total).
 * @throws {NotFoundError} `category_not_found` (404), deleting none, unless every id is the reader's.
 */
export async function deleteCategories(db: Database, userId: string, ids: string[]): Promise<DeleteCategoriesResponse> {
    return db.transaction(async (tx) => {
        const ownCategories = and(eq(categories.userId, userId), inArray(categories.id, ids));
        const inDeletedCategories = and(eq(subscriptions.userId, userId), inArray(subscriptions.categoryId, ids));

        // Locked first: a feed being moved into one of them waits until we're done, so the undo lists every feed that was in it.
        const deleted = await tx.select(CATEGORY_COLUMNS).from(categories).where(ownCategories).orderBy(categories.id).for('update');

        if (deleted.length !== ids.length)
            throw categoryNotFoundError();

        // Read before the update, which sets their category to null. The foreign key's SET NULL would move them too, but
        // couldn't tell us which feeds were in which category.
        const moved = await tx
            .select({ feedId: subscriptions.feedId, categoryId: subscriptions.categoryId })
            .from(subscriptions)
            .where(inDeletedCategories)
            .orderBy(subscriptions.feedId)
            .for('update');

        await tx.update(subscriptions).set({ categoryId: null }).where(inDeletedCategories);
        await tx.delete(categories).where(ownCategories);

        if (moved.length > MAX_UNDO_ENTRIES)
            return { undo: null };

        const undo = deleted.map((category) => ({
            category,
            feedIds: moved.filter((subscription) => subscription.categoryId === category.id).map((subscription) => subscription.feedId),
        }));

        return { undo: { deleted: undo } };
    });
}

/**
 * Puts deleted categories back with their ids, places and pins, and moves back their feeds still in Uncategorized.
 * Safe to repeat.
 *
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param undo - The deletes' undos, oldest first.
 * @returns The categories back (in list order, repeats included), and each that couldn't come back (its name or id is
 * taken) with why.
 * @throws {ConflictError} `category_limit_reached` (409), restoring none, when they'd take the reader past
 * MAX_CATEGORIES.
 */
export async function restoreCategories(db: Database, userId: string, { deleted }: CategoriesUndo): Promise<RestoreCategoriesResponse> {
    return db.transaction(async (tx) => {
        // The pin lock first (the lock order): an old pin position taken since the delete goes after the last pin.
        const pinPositions = await restoredPinPositions(tx, userId, deleted.map((undo) => undo.category.pinPosition));
        const placed = deleted.map((undo, index) => ({ ...undo, category: { ...undo.category, pinPosition: pinPositions[index] ?? null } }));

        // Then the library lock: a catalogue follow adds the same names in another order, and each would wait for the other.
        await takeLibraryLock(tx, userId);
        // Every category in id order, as every write locks them: each one put back pushes the ones after it down.
        await tx.select({ id: categories.id }).from(categories).where(eq(categories.userId, userId)).orderBy(categories.id).for('update');

        // Highest position first. Each one pushes the categories at or after its place down one, so restoring B before D
        // in A B C D would push D under C (A B D C). Equal positions (two deletes with a reorder between) go most recent
        // first: `deleted` is oldest first, and the sort is stable, so the reversed order holds among ties.
        const backToFront = [...placed].reverse().sort((a, b) => b.category.position - a.category.position);
        const restored: CategoryUndo[] = [];
        const backIds: string[] = [];
        const failed: RestoreCategoriesResponse['failed'] = [];

        // shortcut: one insert and one shift per category (at most MAX_CATEGORIES); renumber with row_number() if batches grow.
        for (const undo of backToFront) {
            const outcome = await insertInPlace(tx, userId, undo.category);

            if (outcome === 'restored') {
                restored.push(undo);
                backIds.push(undo.category.id);
            } else if (outcome === 'already_restored') {
                backIds.push(undo.category.id);
            } else {
                failed.push({ id: undo.category.id, code: outcome });
            }
        }

        // Counted after every insert, so throwing here rolls them all back.
        if (await tx.$count(categories, eq(categories.userId, userId)) > MAX_CATEGORIES)
            throw categoryLimitError();

        await moveFeedsBack(tx, userId, restored);

        // Read back at the end: a category restored after it in the loop may have pushed it down one.
        const back =
            backIds.length === 0
                ? []
                : await tx
                        .select(CATEGORY_COLUMNS)
                        .from(categories)
                        .where(and(eq(categories.userId, userId), inArray(categories.id, backIds)))
                        .orderBy(categories.position, categories.id);

        return { categories: back, failed };
    });
}

/**
 * Inserts one restored category, then moves the categories at or after its place down one. The insert comes first, so
 * a repeated restore stops there with nothing written.
 *
 * @param tx - Transaction to run in.
 * @param userId - The signed-in reader.
 * @param category - The category as it was.
 * @returns 'restored', or why it wasn't ({@link classifyInsertConflict}).
 */
async function insertInPlace(tx: Transaction, userId: string, category: Category): Promise<RestoreOutcome> {
    // Its old slug if still free, else the next free one its name gives. The old slug comes from the browser's undo.
    const taken = await takenCategorySlugs(tx, userId);
    const slug = isFreeSlug(category.slug, taken) ? category.slug : pickFreeSlug(slugify(category.name, 'category'), taken);
    const [inserted] = await tx
        .insert(categories)
        .values({ ...category, slug, userId })
        .onConflictDoNothing()
        .returning({ id: categories.id });

    if (!inserted)
        return classifyInsertConflict(tx, userId, category.id);

    await tx
        .update(categories)
        .set({ position: sql`${categories.position} + 1` })
        .where(and(eq(categories.userId, userId), gte(categories.position, category.position), ne(categories.id, category.id)));

    return 'restored';
}

/**
 * Why a restored category's insert hit a unique key.
 *
 * @param tx - Transaction to run in.
 * @param userId - The signed-in reader.
 * @param id - The category's id.
 * @returns 'already_restored' when the id is already the reader's, 'category_exists' when it's someone else's, else
 * 'category_name_taken'.
 */
async function classifyInsertConflict(tx: Transaction, userId: string, id: string): Promise<RestoreOutcome> {
    const [owner] = await tx.select({ userId: categories.userId }).from(categories).where(eq(categories.id, id));

    // shortcut: a slug another write took between takenCategorySlugs and the insert also lands here; it needs two writes in the
    // same instant on one reader's categories. Check the name too if it ever shows up.
    if (!owner)
        return 'category_name_taken';

    return owner.userId === userId ? 'already_restored' : 'category_exists';
}

/**
 * Moves restored categories' feeds back: only feeds the reader still follows and hasn't put in another category
 * since. Locked in feed order first, like every write that locks several subscriptions.
 *
 * @param tx - Transaction to run in; its locks are held until it commits.
 * @param userId - The signed-in reader.
 * @param restored - The categories restored just now, with their feeds.
 */
async function moveFeedsBack(tx: Transaction, userId: string, restored: CategoryUndo[]): Promise<void> {
    const feedIds = restored.flatMap((undo) => undo.feedIds);
    const categoryIds = restored.flatMap((undo) => undo.feedIds.map(() => undo.category.id));

    if (feedIds.length === 0)
        return;

    await tx
        .select({ id: subscriptions.id })
        .from(subscriptions)
        .where(and(eq(subscriptions.userId, userId), inArray(subscriptions.feedId, feedIds), isNull(subscriptions.categoryId)))
        .orderBy(subscriptions.feedId)
        .for('update');

    // One statement for every category: unnest pairs each feed with its category, row by row.
    await tx.execute(sql`
        update ${subscriptions}
        set category_id = restored.category_id, updated_at = now()
        from unnest(${sql.param(feedIds)}::uuid[], ${sql.param(categoryIds)}::uuid[]) as restored(feed_id, category_id)
        where ${subscriptions.userId} = ${userId} and ${subscriptions.feedId} = restored.feed_id and ${subscriptions.categoryId} is null
    `);
}
