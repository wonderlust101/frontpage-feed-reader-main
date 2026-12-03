// Every write takes the reader's pin lock first, so two tabs can't hand out the same position, then locks rows like every
// other write: categories before subscriptions, subscriptions in feed order.

import { and, eq, inArray, sql, type Column } from 'drizzle-orm';
import { MAX_PINS, type PinTarget } from '@frontpage/shared';
import type { Database, Transaction } from '../../db';
import { ConflictError } from '../../errors';
import { categoryNotFoundError } from '../categories/categories.queries';
import { categories } from '../categories/categories.schema';
import { subscriptionNotFoundError } from '../subscriptions/subscriptions.queries';
import { subscriptions } from '../subscriptions/subscriptions.schema';
import { readPinned, takePinLock } from './pins.queries';

/** Where a write puts a target: a position, or null to unpin it. */
interface PinPlacement extends PinTarget {
    pinPosition: number | null;
}

/**
 * Pins categories and feeds after the last pin, in the order given; targets already pinned keep their place. All or
 * nothing.
 *
 * @remarks Pins are one list across two tables: a pin_position on each category and subscription, lowest first. A pin
 * lives on its row, so deleting the row unpins it, and an undo that puts the row back puts the pin back (unpinned if
 * MAX_PINS is full by then).
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param targets - The categories and feeds (by subscription id) to pin.
 * @throws {NotFoundError} `category_not_found` or `subscription_not_found` (404) for a target that isn't the reader's.
 * @throws {ConflictError} `pin_limit_reached` (409) past MAX_PINS in all.
 */
export async function pinTargets(db: Database, userId: string, targets: PinTarget[]): Promise<void> {
    await db.transaction(async (tx) => {
        await takePinLock(tx, userId);

        const pinned = await readPinned(tx, userId);

        await lockTargets(tx, userId, targets);

        const pinnedKeys = new Set(pinned.map(pinKey));
        const added = targets.filter((target) => !pinnedKeys.has(pinKey(target)));

        if (pinned.length + added.length > MAX_PINS)
            throw new ConflictError('pin_limit_reached', `You can pin at most ${MAX_PINS} categories and feeds`);

        const nextPosition = Math.max(-1, ...pinned.map((pin) => pin.pinPosition)) + 1;

        await placePins(
            tx,
            userId,
            added.map((target, index) => ({ ...target, pinPosition: nextPosition + index })),
        );
    });
}

/**
 * Unpins categories and feeds; a target that isn't pinned stays unpinned, so it's safe to repeat. All or nothing.
 *
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param targets - The categories and feeds to unpin.
 * @throws {NotFoundError} `category_not_found` or `subscription_not_found` (404) for a target that isn't the reader's.
 */
export async function unpinTargets(db: Database, userId: string, targets: PinTarget[]): Promise<void> {
    await db.transaction(async (tx) => {
        await takePinLock(tx, userId);
        await lockTargets(tx, userId, targets);
        await placePins(
            tx,
            userId,
            targets.map((target) => ({ ...target, pinPosition: null })),
        );
    });
}

/**
 * Puts the reader's pins in a new order, renumbered from 0.
 *
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param targets - Exactly what the reader has pinned, in the new order.
 * @throws {ConflictError} `pins_changed` (409) when it isn't exactly their pins (another tab pinned or unpinned).
 */
export async function reorderPins(db: Database, userId: string, targets: PinTarget[]): Promise<void> {
    await db.transaction(async (tx) => {
        await takePinLock(tx, userId);

        const pinned = await readPinned(tx, userId);
        const wanted = new Set(targets.map(pinKey));

        if (pinned.length !== wanted.size || !pinned.every((pin) => wanted.has(pinKey(pin))))
            throw new ConflictError('pins_changed', 'Your pins changed elsewhere. Reload them and try again.');

        await lockTargets(tx, userId, targets);
        await placePins(
            tx,
            userId,
            targets.map((target, index) => ({ ...target, pinPosition: index })),
        );
    });
}

/**
 * Locks the targets' rows: categories by id, then subscriptions in feed order.
 *
 * @param tx - Transaction to run in; its locks are held until it commits.
 * @param userId - The signed-in reader.
 * @param targets - The categories and feeds.
 * @throws {NotFoundError} `category_not_found`, else `subscription_not_found` (404), unless every one is the reader's: the same answer as for one that doesn't
 * exist.
 */
async function lockTargets(tx: Transaction, userId: string, targets: PinTarget[]): Promise<void> {
    const categoryIds = idsOfType(targets, 'category');
    const subscriptionIds = idsOfType(targets, 'feed');
    const ownCategories =
        categoryIds.length === 0
            ? []
            : await tx
                    .select({ id: categories.id })
                    .from(categories)
                    .where(and(eq(categories.userId, userId), inArray(categories.id, categoryIds)))
                    .orderBy(categories.id)
                    .for('update');
    const ownSubscriptions =
        subscriptionIds.length === 0
            ? []
            : await tx
                    .select({ id: subscriptions.id })
                    .from(subscriptions)
                    .where(and(eq(subscriptions.userId, userId), inArray(subscriptions.id, subscriptionIds)))
                    .orderBy(subscriptions.feedId)
                    .for('update');

    if (ownCategories.length !== categoryIds.length)
        throw categoryNotFoundError();

    if (ownSubscriptions.length !== subscriptionIds.length)
        throw subscriptionNotFoundError();
}

/**
 * Writes pin positions, one statement per table (CASE gives each row its position; null unpins).
 *
 * @param tx - Transaction to run in.
 * @param userId - The signed-in reader.
 * @param placements - Each target and its new position.
 */
async function placePins(tx: Transaction, userId: string, placements: PinPlacement[]): Promise<void> {
    const forCategories = placements.filter((placement) => placement.type === 'category');
    const forFeeds = placements.filter((placement) => placement.type === 'feed');

    if (forCategories.length > 0) {
        await tx
            .update(categories)
            .set({ pinPosition: positionByIdCase(categories.id, forCategories) })
            .where(and(eq(categories.userId, userId), inArray(categories.id, idsOfType(forCategories, 'category'))));
    }

    if (forFeeds.length > 0) {
        await tx
            .update(subscriptions)
            .set({ pinPosition: positionByIdCase(subscriptions.id, forFeeds) })
            .where(and(eq(subscriptions.userId, userId), inArray(subscriptions.id, idsOfType(forFeeds, 'feed'))));
    }
}

/**
 * A CASE expression giving each row its position. Parameters arrive untyped, so the casts keep CASE comparing uuids
 * and returning integers (or null).
 *
 * @param idColumn - The id column to match on.
 * @param placements - Each target and its position.
 * @returns The SQL expression.
 */
function positionByIdCase(idColumn: Column, placements: PinPlacement[]) {
    const branches = placements.map((placement) => sql`when ${placement.id}::uuid then ${placement.pinPosition}::integer`);

    return sql<number | null>`case ${idColumn} ${sql.join(branches, sql` `)} end`;
}

/**
 * The ids of the targets of one type.
 *
 * @param targets - Categories and feeds.
 * @param type - 'category' or 'feed'.
 * @returns Their ids, in order.
 */
function idsOfType(targets: PinTarget[], type: PinTarget['type']): string[] {
    return targets.filter((target) => target.type === type).map((target) => target.id);
}

/**
 * A key that tells a category and a feed with the same id apart.
 *
 * @param target - A category or feed.
 * @returns "category:<id>" or "feed:<id>".
 */
function pinKey(target: PinTarget): string {
    return `${target.type}:${target.id}`;
}
