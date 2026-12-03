import { and, eq } from 'drizzle-orm';
import type { Database, Transaction } from '../../db';
import { NotFoundError } from '../../errors';
import { categories } from './categories.schema';

/**
 * Checks a category is the reader's.
 *
 * @param db - Database to read.
 * @param userId - The signed-in reader.
 * @param categoryId - The category's id.
 * @throws {NotFoundError} `category_not_found` (404) unless it's the reader's: the same answer as for one that doesn't
 * exist.
 */
export async function assertOwnCategory(db: Database, userId: string, categoryId: string): Promise<void> {
    const [category] = await db
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.id, categoryId), eq(categories.userId, userId)));

    if (!category)
        throw categoryNotFoundError();
}

/**
 * {@link assertOwnCategory} for a write: also holds the category (KEY SHARE) until the transaction commits, so it can't
 * be deleted meanwhile; a rename isn't blocked. Kept off read paths, where a row lock would write to the row.
 *
 * @param tx - Transaction to run in; its lock is held until it commits.
 * @param userId - The signed-in reader.
 * @param categoryId - The category's id.
 * @throws {NotFoundError} `category_not_found` (404) unless the category is the reader's.
 */
export async function lockOwnCategory(tx: Transaction, userId: string, categoryId: string): Promise<void> {
    const [category] = await tx
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.id, categoryId), eq(categories.userId, userId)))
        .for('key share');

    if (!category)
        throw categoryNotFoundError();
}

/**
 * The error for a category that isn't the reader's.
 *
 * @returns `category_not_found` (404).
 */
export function categoryNotFoundError(): NotFoundError {
    return new NotFoundError('category_not_found', 'Category not found');
}
