// Categories: a reader's own folders for feeds. Every query is scoped by the reader's id, so another reader's category
// is simply "not found" (404), the same answer as for one that doesn't exist. Writes that lock rows lock categories
// before subscriptions (and subscriptions in feed order), so two of them can't deadlock.

import { and, eq, gte, inArray, isNull, ne, sql } from 'drizzle-orm';
import {
    MAX_CATEGORIES,
    MAX_UNDO_ENTRIES,
    type CategoriesUndo,
    type Category,
    type CategoryListResponse,
    type CategoryUndo,
    type CreateCategoryRequest,
    type DeleteCategoriesResponse,
    type RestoreCategoriesResponse,
    type UpdateCategoryRequest,
} from '@frontpage/shared';
import type { Database, Transaction } from '../../db';
import { ConflictError } from '../../errors';
import { isConstraintViolation } from '../../lib/error-code';
import { countItems } from '../items/items.queries';
import { pinsStillFit } from '../pins/pins.queries';
import { subscriptions } from '../subscriptions/subscriptions.schema';
import { categoryNotFoundError } from './categories.queries';
import { categories } from './categories.schema';

// How one entry of a restore went: back now, back already (a repeated restore), or why it can't come back.
type RestoreOutcome = 'restored' | 'already_restored' | RestoreCategoriesResponse['failed'][number]['code'];

const NAME_UNIQUE_INDEX = 'categories_user_id_name_unique';

// A category as the API sends it.
const CATEGORY_COLUMNS = {
    id: categories.id,
    name: categories.name,
    color: categories.color,
    position: categories.position,
    pinPosition: categories.pinPosition,
};

// In sidebar order, with unread counts from countItems, so the sidebar and the lists never disagree. A category created
// between the two queries has no count yet and shows 0.
export async function listCategories(db: Database, userId: string): Promise<CategoryListResponse> {
    const [counts, rows] = await Promise.all([
        countItems(db, userId),
        db.select(CATEGORY_COLUMNS).from(categories).where(eq(categories.userId, userId)).orderBy(categories.position, categories.id),
    ]);

    const unreadByCategory = new Map(counts.categories.map((count) => [count.categoryId, count.unread]));
    const uncategorizedUnread = unreadByCategory.get(null);

    return {
        categories: rows.map((category) => ({ ...category, unread: unreadByCategory.get(category.id) ?? 0 })),
        uncategorized: uncategorizedUnread === undefined ? null : { unread: uncategorizedUnread },
        feeds: counts.feeds.map(({ feedId, unread }) => ({ feedId, unread })),
        unreadTotal: counts.total.unread,
        itemTotal: counts.total.items,
    };
}

// One of the reader's categories, without counts: a single indexed row, for a page that only needs its name and color.
// Throws `category_not_found` (404).
export async function getCategory(db: Database, userId: string, id: string): Promise<Category> {
    const [category] = await db
        .select(CATEGORY_COLUMNS)
        .from(categories)
        .where(and(eq(categories.id, id), eq(categories.userId, userId)));

    if (!category)
        throw categoryNotFoundError();

    return category;
}

// Added at the end of the list. Throws `category_name_taken` or `category_limit_reached` (409).
export async function createCategory(db: Database, userId: string, { name, color = null }: CreateCategoryRequest): Promise<Category> {
    // shortcut: two creates at once can both pass this check and reach MAX_CATEGORIES + 1; lock the user row if it must be exact.
    if (await db.$count(categories, eq(categories.userId, userId)) >= MAX_CATEGORIES)
        throw limitReachedError();

    const endOfList = sql<number>`(select coalesce(max(${categories.position}) + 1, 0) from ${categories} where ${categories.userId} = ${userId})`;

    // The name's unique index is the only conflict a fresh row can hit.
    const [created] = await db
        .insert(categories)
        .values({ userId, name, color, position: endOfList })
        .onConflictDoNothing()
        .returning(CATEGORY_COLUMNS);

    if (!created)
        throw nameTakenError();

    return created;
}

// Fields missing from `changes` stay as they are. Throws `category_not_found` (404) or `category_name_taken` (409).
export async function updateCategory(db: Database, userId: string, id: string, changes: UpdateCategoryRequest): Promise<Category> {
    const [updated] = await db
        .update(categories)
        .set(changes)
        .where(and(eq(categories.id, id), eq(categories.userId, userId)))
        .returning(CATEGORY_COLUMNS)
        .catch((err: unknown) => {
            throw isConstraintViolation(err, NAME_UNIQUE_INDEX) ? nameTakenError() : err;
        });

    if (!updated)
        throw categoryNotFoundError();

    return updated;
}

// `ids` must be exactly the reader's categories; otherwise (another tab added or deleted one) `categories_changed` (409).
export async function reorderCategories(db: Database, userId: string, ids: string[]): Promise<void> {
    await db.transaction(async (tx) => {
        // Locked so a delete or another reorder can't change the set between this check and the update.
        const current = await tx.select({ id: categories.id }).from(categories).where(eq(categories.userId, userId)).for('update');
        const wanted = new Set(ids);

        if (current.length !== wanted.size || !current.every((category) => wanted.has(category.id)))
            throw new ConflictError('categories_changed', 'Your categories changed elsewhere. Reload them and try again.');

        // One statement for the whole list. Parameters arrive untyped, so the casts keep CASE comparing uuids and returning integers.
        const newPosition = sql<number>`case ${categories.id} ${sql.join(
            ids.map((id, position) => sql`when ${id}::uuid then ${position}::integer`),
            sql` `,
        )} end`;

        await tx
            .update(categories)
            .set({ position: newPosition })
            .where(and(eq(categories.userId, userId), inArray(categories.id, ids)));
    });
}

// Their feeds move to Uncategorized. All or none: any id that isn't one of the reader's → `category_not_found` (404).
// Answers with what restoreCategories needs to undo it (null past MAX_UNDO_ENTRIES feeds in total).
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

// Puts deleted categories back with their ids and places, and moves back their feeds still in Uncategorized. One that
// can't come back (its name or id is taken) is listed in `failed`; the rest are restored. Safe to repeat. Throws
// `category_limit_reached` (409), restoring none, when they'd take the reader past MAX_CATEGORIES.
export async function restoreCategories(db: Database, userId: string, { deleted }: CategoriesUndo): Promise<RestoreCategoriesResponse> {
    return db.transaction(async (tx) => {
        // Highest position first. Each one pushes the categories at or after its place down one, so restoring B before D
        // in A B C D would push D under C (A B D C). Equal positions (two deletes with a reorder between) go most recent
        // first: `deleted` is oldest first, and the sort is stable, so the reversed order holds among ties.
        const backToFront = [...deleted].reverse().sort((a, b) => b.category.position - a.category.position);
        const restored: CategoryUndo[] = [];
        const backIds: string[] = [];
        const failed: RestoreCategoriesResponse['failed'] = [];
        // Pinned ones come back unpinned if pins added since the delete leave no room.
        const canKeepPins = await pinsStillFit(tx, userId, deleted.filter((undo) => undo.category.pinPosition !== null).length);

        // shortcut: one insert and one shift per category (at most MAX_CATEGORIES); renumber with row_number() if batches grow.
        for (const undo of backToFront) {
            const outcome = await insertInPlace(tx, userId, canKeepPins ? undo.category : { ...undo.category, pinPosition: null });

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
            throw limitReachedError();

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

// Inserted before anything else changes, so a repeated restore stops here with nothing written. Then the categories at
// or after its place move down one.
async function insertInPlace(tx: Transaction, userId: string, category: Category): Promise<RestoreOutcome> {
    const [inserted] = await tx
        .insert(categories)
        .values({ ...category, userId })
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

// The insert hit a unique key: the id is already the reader's (restored before), someone else's, or the name is taken.
async function classifyInsertConflict(tx: Transaction, userId: string, id: string): Promise<RestoreOutcome> {
    const [owner] = await tx.select({ userId: categories.userId }).from(categories).where(eq(categories.id, id));

    if (!owner)
        return 'category_name_taken';

    return owner.userId === userId ? 'already_restored' : 'category_exists';
}

// Only feeds the reader still follows and hasn't put in another category since. Locked in feed order first, like
// every write that locks several subscriptions.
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

function nameTakenError() {
    return new ConflictError('category_name_taken', 'You already have a category with this name');
}

function limitReachedError() {
    return new ConflictError('category_limit_reached', `You can have at most ${MAX_CATEGORIES} categories`);
}
