import { and, eq, isNotNull, sql } from 'drizzle-orm';
import { MAX_PINS, type PinTarget } from '@frontpage/shared';
import type { Transaction } from '../../db';
import { categories } from '../categories/categories.schema';
import { subscriptions } from '../subscriptions/subscriptions.schema';

interface Pin extends PinTarget {
    pinPosition: number;
}

/**
 * For an undo putting pinned rows back: whether `count` more pins fit under MAX_PINS (pins added since the delete can
 * fill the room). Takes the pin lock, so call it before the undo locks any row.
 *
 * @param tx - Transaction to run in; the pin lock is held until it commits.
 * @param userId - The signed-in reader.
 * @param count - How many pinned rows the undo puts back.
 * @returns True when they all fit.
 */
export async function pinsStillFit(tx: Transaction, userId: string, count: number): Promise<boolean> {
    if (count === 0)
        return true;

    await takePinLock(tx, userId);

    return (await readPinned(tx, userId)).length + count <= MAX_PINS;
}

/**
 * Takes the reader's pin lock, held until the transaction ends. An advisory lock, because an empty pinned set has no
 * rows to lock: two first pins would otherwise both take position 0.
 *
 * @param tx - Transaction to hold it in.
 * @param userId - The signed-in reader.
 */
export async function takePinLock(tx: Transaction, userId: string): Promise<void> {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`pins:${userId}`}, 0))`);
}

/**
 * The reader's pinned categories and feeds.
 *
 * @param tx - Transaction to read in (after the pin lock).
 * @param userId - The signed-in reader.
 * @returns Each pin's type, id and position, unordered.
 */
export async function readPinned(tx: Transaction, userId: string): Promise<Pin[]> {
    // Typed as numbers: the filter leaves out the null (unpinned) rows.
    const pinnedCategories = await tx
        .select({ id: categories.id, pinPosition: sql<number>`${categories.pinPosition}` })
        .from(categories)
        .where(and(eq(categories.userId, userId), isNotNull(categories.pinPosition)));
    const pinnedFeeds = await tx
        .select({ id: subscriptions.id, pinPosition: sql<number>`${subscriptions.pinPosition}` })
        .from(subscriptions)
        .where(and(eq(subscriptions.userId, userId), isNotNull(subscriptions.pinPosition)));

    return [
        ...pinnedCategories.map((row) => ({ type: 'category' as const, ...row })),
        ...pinnedFeeds.map((row) => ({ type: 'feed' as const, ...row })),
    ];
}
