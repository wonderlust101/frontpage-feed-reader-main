// Categories: a reader's own folders for feeds. Every query is scoped by the reader's id, so another reader's category
// is simply "not found" (404), the same answer as for one that doesn't exist.

import { and, eq, gte, inArray, isNull, ne, sql } from 'drizzle-orm';
import {
    MAX_CATEGORIES,
    MAX_UNDO_ENTRIES,
    type Category,
    type CategoryUndo,
    type CreateCategoryRequest,
    type DeleteCategoryResponse,
    type UpdateCategoryRequest,
} from '@frontpage/shared';
import type { Database, Transaction } from '../../db';
import { ConflictError, NotFoundError } from '../../errors';
import { isConstraintViolation } from '../../lib/error-code';
import { subscriptions } from '../subscriptions/subscriptions.schema';
import { categories } from './categories.schema';

const NAME_UNIQUE_INDEX = 'categories_user_id_name_unique';

// A category as the API sends it.
export const CATEGORY_COLUMNS = {
    id: categories.id,
    name: categories.name,
    color: categories.color,
    position: categories.position,
};

export async function assertOwnCategory(db: Database, userId: string, categoryId: string): Promise<void> {
    const [category] = await db
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.id, categoryId), eq(categories.userId, userId)));

    if (!category)
        throw categoryNotFoundError();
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

// Its feeds move to Uncategorized. Answers with what restoreCategory needs to undo it (null past MAX_UNDO_ENTRIES feeds).
export async function deleteCategory(db: Database, userId: string, id: string): Promise<DeleteCategoryResponse> {
    return db.transaction(async (tx) => {
        const ownCategory = and(eq(categories.id, id), eq(categories.userId, userId));

        // Locked first: a feed being moved into it waits until we're done, so the undo lists every feed that was in it.
        const [category] = await tx.select(CATEGORY_COLUMNS).from(categories).where(ownCategory).for('update');

        if (!category)
            throw categoryNotFoundError();

        // The foreign key's SET NULL would do this too, but couldn't tell us which feeds moved.
        const moved = await tx
            .update(subscriptions)
            .set({ categoryId: null })
            .where(and(eq(subscriptions.userId, userId), eq(subscriptions.categoryId, id)))
            .returning({ feedId: subscriptions.feedId });

        await tx.delete(categories).where(ownCategory);

        const feedIds = moved.map((subscription) => subscription.feedId);

        return { undo: feedIds.length > MAX_UNDO_ENTRIES ? null : { category, feedIds } };
    });
}

// Puts a deleted category back with its id and place, and moves back the feeds still in Uncategorized. Safe to repeat:
// if the reader already has it, nothing changes (`created` false). Throws `category_exists`, `category_name_taken` or
// `category_limit_reached` (409).
export async function restoreCategory(db: Database, userId: string, { category, feedIds }: CategoryUndo): Promise<{ category: Category; created: boolean }> {
    return db.transaction(async (tx) => {
        // Inserted before anything else changes: a repeated restore stops here (after the first commits) with nothing written.
        const [restored] = await tx
            .insert(categories)
            .values({ ...category, userId })
            .onConflictDoNothing()
            .returning(CATEGORY_COLUMNS);

        if (!restored)
            return { category: await findOwnOrConflict(tx, userId, category.id), created: false };

        // Counted after the insert, so throwing here also rolls it back.
        if (await tx.$count(categories, eq(categories.userId, userId)) > MAX_CATEGORIES)
            throw limitReachedError();

        await tx
            .update(categories)
            .set({ position: sql`${categories.position} + 1` })
            .where(and(eq(categories.userId, userId), gte(categories.position, category.position), ne(categories.id, category.id)));

        // Only feeds the reader still follows and hasn't put in another category since.
        if (feedIds.length > 0) {
            await tx
                .update(subscriptions)
                .set({ categoryId: category.id })
                .where(and(eq(subscriptions.userId, userId), inArray(subscriptions.feedId, feedIds), isNull(subscriptions.categoryId)));
        }

        return { category: restored, created: true };
    });
}

// Why a restore's insert hit a conflict: the reader already has it (returned as is), or its id or name is taken.
async function findOwnOrConflict(tx: Transaction, userId: string, id: string): Promise<Category> {
    const [own] = await tx
        .select(CATEGORY_COLUMNS)
        .from(categories)
        .where(and(eq(categories.id, id), eq(categories.userId, userId)));

    if (own)
        return own;

    const [taken] = await tx.select({ id: categories.id }).from(categories).where(eq(categories.id, id));

    throw taken ? new ConflictError('category_exists', 'This category can no longer be restored') : nameTakenError();
}

function categoryNotFoundError() {
    return new NotFoundError('category_not_found', 'Category not found');
}

function nameTakenError() {
    return new ConflictError('category_name_taken', 'You already have a category with this name');
}

function limitReachedError() {
    return new ConflictError('category_limit_reached', `You can have at most ${MAX_CATEGORIES} categories`);
}
