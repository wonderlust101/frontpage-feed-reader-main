// Writes that lock rows lock categories before subscriptions (and subscriptions in feed order), so two can't deadlock.
// Every query is scoped to the reader: another reader's category is "not found" (404), like one that doesn't exist.

import { and, eq, gte, inArray, isNull, ne, sql, type SQL } from 'drizzle-orm';
import {
    MAX_CATEGORIES,
    MAX_UNDO_ENTRIES,
    UNCATEGORIZED,
    slugify,
    type CategoriesUndo,
    type Category,
    type CategoryColor,
    type CategoryListResponse,
    type CategoryUndo,
    type CreateCategoryRequest,
    type DeleteCategoriesResponse,
    type RestoreCategoriesResponse,
    type UpdateCategoryRequest,
} from '@frontpage/shared';
import type { Database, Transaction } from '../../db';
import { ConflictError } from '../../errors';
import { isConstraintViolation, retryOnClash } from '../../lib/error-code';
import { isFreeSlug, pickFreeSlug } from '../../lib/slug';
import { countItems } from '../items/items.queries';
import { restoredPinPositions } from '../pins/pins.queries';
import { subscriptions } from '../subscriptions/subscriptions.schema';
import { categoryNotFoundError, takeLibraryLock } from './categories.queries';
import { categories } from './categories.schema';
import type { CategoryRef } from './categories.types';

/** How one entry of a restore went: back now, back already (a repeated restore), or why it can't come back. */
type RestoreOutcome = 'restored' | 'already_restored' | RestoreCategoriesResponse['failed'][number]['code'];

const NAME_UNIQUE_INDEX = 'categories_user_id_name_unique';
const SLUG_UNIQUE_INDEX = 'categories_user_id_slug_unique';

/** What {@link ensureCategories} can clash on, for the retryOnClash around its transaction. */
export const CATEGORY_UNIQUE_INDEXES = [NAME_UNIQUE_INDEX, SLUG_UNIQUE_INDEX];

const CATEGORY_COLUMNS = {
    id: categories.id,
    name: categories.name,
    slug: categories.slug,
    color: categories.color,
    position: categories.position,
    pinPosition: categories.pinPosition,
    layout: categories.layout,
};

/**
 * The reader's categories with unread counts, from {@link countItems} so the sidebar and the lists never disagree.
 *
 * @param db - Database to read.
 * @param userId - The signed-in reader.
 * @returns The categories in sidebar order with their unread counts (a category created between the two queries
 * shows 0), Uncategorized's count (null when no feed lacks a category), each feed's unread count and the totals.
 */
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

/**
 * One of the reader's categories, without counts: a single indexed row, for a page that only needs its name and color.
 *
 * @param db - Database to read.
 * @param userId - The signed-in reader.
 * @param ref - The category's id or slug.
 * @returns The category.
 * @throws {NotFoundError} `category_not_found` (404) unless it's the reader's.
 */
export async function getCategory(db: Database, userId: string, ref: CategoryRef): Promise<Category> {
    const match = 'id' in ref ? eq(categories.id, ref.id) : eq(categories.slug, ref.slug);
    const [category] = await db
        .select(CATEGORY_COLUMNS)
        .from(categories)
        .where(and(match, eq(categories.userId, userId)));

    if (!category)
        throw categoryNotFoundError();

    return category;
}

/**
 * Creates a category at the end of the reader's list.
 *
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param request - Its name, and optionally its color.
 * @returns The category.
 * @throws {ConflictError} `category_name_taken` or `category_limit_reached` (409).
 */
export async function createCategory(db: Database, userId: string, { name, color = null }: CreateCategoryRequest): Promise<Category> {
    return retryOnClash(() => db.transaction(async (tx) => {
        // Counted under the lock: past the limit, a reader could no longer reorder (the request takes MAX_CATEGORIES ids).
        await takeLibraryLock(tx, userId);

        if (await tx.$count(categories, eq(categories.userId, userId)) >= MAX_CATEGORIES)
            throw limitReachedError();

        const slug = pickFreeSlug(slugify(name, 'category'), await takenSlugs(tx, userId));
        const [created] = await tx
            .insert(categories)
            .values({ userId, name, slug, color, position: endOfList(userId) })
            .returning(CATEGORY_COLUMNS)
            .catch((err: unknown) => {
                throw isConstraintViolation(err, NAME_UNIQUE_INDEX) ? nameTakenError() : err;
            });

        if (!created)
            throw new Error('Inserting the category returned no row');

        return created;
    }), SLUG_UNIQUE_INDEX);
}

/**
 * The reader's categories with these names, adding the ones they don't have at the end of their list. Their own are
 * found ignoring case and never changed.
 *
 * @remarks Take the library lock first (`takeLibraryLock`). Renaming a category doesn't take it, so a rename can still
 * get a missing name or slug first; the unique index then refuses the insert, so run the transaction in
 * `retryOnClash` with {@link CATEGORY_UNIQUE_INDEXES}: the next run finds that category.
 * @param tx - Transaction to run in; the categories can't be deleted until it commits.
 * @param userId - The signed-in reader.
 * @param wanted - Each name once, ignoring case, and the color it gets if it's new.
 * @returns The categories in the order of `wanted`, and whether each was added just now.
 * @throws {ConflictError} `category_limit_reached` (409) when the new ones take the reader past MAX_CATEGORIES.
 */
export async function ensureCategories(
    tx: Transaction,
    userId: string,
    wanted: { name: string; color: CategoryColor }[],
): Promise<{ id: string; name: string; isNew: boolean }[]> {
    const names = wanted.map(({ name }) => name);
    // Postgres lowers both sides, so a name matches exactly when the unique index says so. In id order, like every write.
    const own = await tx
        .select({ id: categories.id, name: categories.name, place: sql<number>`wanted.place::integer - 1` })
        .from(categories)
        .innerJoin(sql`unnest(${sql.param(names)}::text[]) with ordinality as wanted(name, place)`, sql`lower(wanted.name) = lower(${categories.name})`)
        .where(eq(categories.userId, userId))
        .orderBy(categories.id)
        .for('key share', { of: categories });
    const ensured = new Map(own.map(({ id, name, place }) => [place, { id, name, isNew: false }]));

    if (ensured.size < wanted.length) {
        const taken = await takenSlugs(tx, userId);
        const added = wanted.flatMap(({ name, color }, place) => {
            if (ensured.has(place))
                return [];

            const slug = pickFreeSlug(slugify(name, 'category'), taken);
            const id = crypto.randomUUID();

            taken.add(slug);
            ensured.set(place, { id, name, isNew: true });

            return { id, userId, name, slug, color };
        });

        await tx.insert(categories).values(added.map((row, index) => ({ ...row, position: sql<number>`${endOfList(userId)} + ${index}::integer` })));

        // Counted after the insert, so throwing here adds none of them.
        if (await tx.$count(categories, eq(categories.userId, userId)) > MAX_CATEGORIES)
            throw limitReachedError();
    }

    return wanted.flatMap((_, place) => ensured.get(place) ?? []);
}

/**
 * The position after the reader's last category, worked out by the insert that uses it.
 *
 * @param userId - The signed-in reader.
 * @returns The SQL expression: 0 when they have none.
 */
function endOfList(userId: string): SQL<number> {
    return sql<number>`(select coalesce(max(${categories.position}) + 1, 0) from ${categories} where ${categories.userId} = ${userId})`;
}

/**
 * The slugs a category of the reader's can't take: their others' (all of them, at most MAX_CATEGORIES) and
 * "uncategorized", the Uncategorized page's.
 *
 * @param db - Database or transaction to read.
 * @param userId - The signed-in reader.
 * @param exceptId - A category whose own slug stays free to it (the one being renamed).
 * @returns The taken slugs.
 */
async function takenSlugs(db: Database | Transaction, userId: string, exceptId?: string): Promise<Set<string>> {
    const rows = await db
        .select({ slug: categories.slug })
        .from(categories)
        .where(and(eq(categories.userId, userId), exceptId ? ne(categories.id, exceptId) : undefined));

    return new Set([UNCATEGORIZED, ...rows.map((row) => row.slug)]);
}

/**
 * Renames or recolours one of the reader's categories; fields missing from `changes` stay as they are.
 *
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param id - The category's id.
 * @param changes - A new name and/or color.
 * @returns The updated category.
 * @throws {NotFoundError} `category_not_found` (404) unless it's the reader's.
 * @throws {ConflictError} `category_name_taken` (409).
 */
export async function updateCategory(db: Database, userId: string, id: string, changes: UpdateCategoryRequest): Promise<Category> {
    const updated = await retryOnClash(async () => {
        // The slug follows a new name; the category's own slug counts as free, so a change of case keeps it.
        const slug = changes.name === undefined ? undefined : pickFreeSlug(slugify(changes.name, 'category'), await takenSlugs(db, userId, id));
        const [row] = await db
            .update(categories)
            .set({ ...changes, ...(slug && { slug }) })
            .where(and(eq(categories.id, id), eq(categories.userId, userId)))
            .returning(CATEGORY_COLUMNS)
            .catch((err: unknown) => {
                throw isConstraintViolation(err, NAME_UNIQUE_INDEX) ? nameTakenError() : err;
            });

        return row;
    }, SLUG_UNIQUE_INDEX);

    if (!updated)
        throw categoryNotFoundError();

    return updated;
}

/**
 * Puts the reader's categories in a new order, in one statement.
 *
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param ids - Every one of the reader's category ids, in the new order.
 * @throws {ConflictError} `categories_changed` (409) when `ids` isn't exactly their categories (another tab added or
 * deleted one).
 */
export async function reorderCategories(db: Database, userId: string, ids: string[]): Promise<void> {
    await db.transaction(async (tx) => {
        // Locked so a delete or another reorder can't change the set between this check and the update; in id order, as
        // every write locks categories, so two writes never wait on each other.
        const current = await tx
            .select({ id: categories.id })
            .from(categories)
            .where(eq(categories.userId, userId))
            .orderBy(categories.id)
            .for('update');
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
    const taken = await takenSlugs(tx, userId);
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

    // shortcut: a slug another write took between takenSlugs and the insert also lands here; it needs two writes in the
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

/**
 * The error for a name the reader already uses.
 *
 * @returns `category_name_taken` (409).
 */
function nameTakenError() {
    return new ConflictError('category_name_taken', 'You already have a category with this name');
}

/**
 * The error for a reader at MAX_CATEGORIES.
 *
 * @returns `category_limit_reached` (409).
 */
function limitReachedError() {
    return new ConflictError('category_limit_reached', `You can have at most ${MAX_CATEGORIES} categories`);
}
