// What other modules may ask about a reader's categories: whether one is theirs, and holding it while they write. It
// imports no service, so items and subscriptions can use it without loading the categories service.

import { and, eq } from 'drizzle-orm';
import type { Database, Transaction } from '../../db';
import { NotFoundError } from '../../errors';
import { categories } from './categories.schema';

export async function assertOwnCategory(db: Database, userId: string, categoryId: string): Promise<void> {
    const [category] = await db
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.id, categoryId), eq(categories.userId, userId)));

    if (!category)
        throw categoryNotFoundError();
}

// assertOwnCategory for a write: also holds the category (KEY SHARE) until the transaction commits, so it can't be
// deleted meanwhile; a rename isn't blocked. Kept off read paths, where a row lock would write to the row.
export async function lockOwnCategory(tx: Transaction, userId: string, categoryId: string): Promise<void> {
    const [category] = await tx
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.id, categoryId), eq(categories.userId, userId)))
        .for('key share');

    if (!category)
        throw categoryNotFoundError();
}

export function categoryNotFoundError(): NotFoundError {
    return new NotFoundError('category_not_found', 'Category not found');
}
