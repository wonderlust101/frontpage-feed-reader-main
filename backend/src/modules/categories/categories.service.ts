// Every query is scoped to the reader: another reader's category is "not found" (404), like one that doesn't exist.

import { and, eq, inArray, ne, sql, type SQL } from 'drizzle-orm';
import {
    MAX_CATEGORIES,
    UNCATEGORIZED,
    slugify,
    type CategoriesResponse,
    type Category,
    type CategoryColor,
    type CreateCategoryRequest,
    type UpdateCategoryRequest,
} from '@frontpage/shared';
import type { Database, Transaction } from '../../db';
import { ConflictError } from '../../errors';
import { isConstraintViolation, retryOnClash } from '../../lib/error-code';
import { pickFreeSlug } from '../../lib/slug';
import { countItems } from '../items/items.queries';
import { categoryNotFoundError, takeLibraryLock } from './categories.queries';
import { categories } from './categories.schema';
import type { CategoryRef } from './categories.types';

const NAME_UNIQUE_INDEX = 'categories_user_id_name_unique';
const SLUG_UNIQUE_INDEX = 'categories_user_id_slug_unique';

/** What {@link ensureCategories} can clash on, for the retryOnClash around its transaction. */
export const CATEGORY_UNIQUE_INDEXES = [NAME_UNIQUE_INDEX, SLUG_UNIQUE_INDEX];

export const CATEGORY_COLUMNS = {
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
 * shows 0), Uncategorized's count (null when no feed lacks a category), each feed's unread count, the totals and
 * the counts they come from.
 */
export async function listCategories(db: Database, userId: string): Promise<CategoriesResponse> {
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
        counts,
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
            throw categoryLimitError();

        const slug = pickFreeSlug(slugify(name, 'category'), await takenCategorySlugs(tx, userId));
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
        const taken = await takenCategorySlugs(tx, userId);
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
            throw categoryLimitError();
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
export async function takenCategorySlugs(db: Database | Transaction, userId: string, exceptId?: string): Promise<Set<string>> {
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
        const slug = changes.name === undefined ? undefined : pickFreeSlug(slugify(changes.name, 'category'), await takenCategorySlugs(db, userId, id));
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
export function categoryLimitError(): ConflictError {
    return new ConflictError('category_limit_reached', `You can have at most ${MAX_CATEGORIES} categories`);
}
