import { and, eq, isNotNull, sql } from 'drizzle-orm';
import { MAX_PINS, type PinTarget } from '@frontpage/shared';
import type { Transaction } from '../../db';
import { categories } from '../categories/categories.schema';
import { subscriptions } from '../subscriptions/subscriptions.schema';

interface Pin extends PinTarget {
    pinPosition: number;
}

/**
 * For an undo putting pinned rows back: the pin position each one gets. Takes the pin lock, so call it before the undo
 * locks any row.
 *
 * @remarks Each keeps its old position if no pin holds it now, otherwise it goes after the last pin (a reorder or a new
 * pin since the delete can take it). They're placed in order of their old positions, so their order among themselves
 * holds. If pins added since leave no room for all of them, none comes back pinned.
 * @param tx - Transaction to run in; the pin lock is held until it commits.
 * @param userId - The signed-in reader.
 * @param wanted - Each row's pin position when it was deleted, or null for one that wasn't pinned.
 * @returns The position for each row, in the order of `wanted`; null means it comes back unpinned.
 */
export async function restoredPinPositions(tx: Transaction, userId: string, wanted: Array<number | null>): Promise<Array<number | null>> {
    const pinnedCount = wanted.filter((position) => position !== null).length;

    if (pinnedCount === 0)
        return wanted;

    await takePinLock(tx, userId);

    const pinned = await readPinned(tx, userId);

    if (pinned.length + pinnedCount > MAX_PINS)
        return wanted.map(() => null);

    const taken = new Set(pinned.map((pin) => pin.pinPosition));
    const placed = [...wanted];
    const byOldPosition = wanted
        .flatMap((position, index) => (position === null ? [] : [{ position, index }]))
        .sort((a, b) => a.position - b.position);

    for (const { position, index } of byOldPosition) {
        const free = taken.has(position) ? Math.max(...taken) + 1 : position;

        placed[index] = free;
        taken.add(free);
    }

    return placed;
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
