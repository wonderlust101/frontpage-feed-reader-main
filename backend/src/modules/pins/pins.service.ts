// Pins: a reader's own categories and feeds kept at the top of the sidebar, as one list across two tables (a
// pin_position on each row, lowest first). A pin lives on its row, so deleting the row unpins it and an undo that puts
// the row back puts the pin back (unpinned if MAX_PINS is full by then). Every write takes the reader's pin lock first, so two tabs can't hand out the same
// position, then locks rows like every other write: categories before subscriptions, subscriptions in feed order.

import { and, eq, inArray, isNotNull, sql, type Column } from 'drizzle-orm';
import { MAX_PINS, type PinTarget } from '@frontpage/shared';
import type { Database, Transaction } from '../../db';
import { ConflictError, NotFoundError } from '../../errors';
import { categories } from '../categories/categories.schema';
import { subscriptions } from '../subscriptions/subscriptions.schema';

type Pin = PinTarget & { pinPosition: number };

// Where a write puts a target: a position, or null to unpin it.
type PinPlacement = PinTarget & { pinPosition: number | null };

// After the last pin, in the order given; targets already pinned keep their place. All or nothing: a target that isn't
// the reader's → `not_found` (404), and more than MAX_PINS in all → `pin_limit_reached` (409).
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

// Safe to repeat: a target that isn't pinned stays unpinned. All or nothing: one that isn't the reader's → `not_found`.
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

// `targets` must be exactly what the reader has pinned, in the new order; otherwise (another tab pinned or unpinned)
// `pins_changed` (409). Positions are renumbered from 0.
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

// For an undo putting pinned rows back: whether `count` more pins fit under MAX_PINS (pins added since the delete can
// fill the room). Takes the pin lock, so call it before the undo locks any row.
export async function pinsStillFit(tx: Transaction, userId: string, count: number): Promise<boolean> {
    if (count === 0)
        return true;

    await takePinLock(tx, userId);

    return (await readPinned(tx, userId)).length + count <= MAX_PINS;
}

// The reader's pin lock, held until the transaction ends. An advisory lock, because an empty pinned set has no rows to
// lock: two first pins would otherwise both take position 0.
async function takePinLock(tx: Transaction, userId: string): Promise<void> {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`pins:${userId}`}, 0))`);
}

async function readPinned(tx: Transaction, userId: string): Promise<Pin[]> {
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

// Locks the targets' rows (categories by id, then subscriptions in feed order); throws `not_found` (404) unless every
// one is the reader's, the same answer as for one that doesn't exist.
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

    if (ownCategories.length !== categoryIds.length || ownSubscriptions.length !== subscriptionIds.length)
        throw new NotFoundError('not_found', 'Category or feed not found');
}

// One statement per table: CASE gives each row its position (null unpins).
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

// Parameters arrive untyped, so the casts keep CASE comparing uuids and returning integers (or null).
function positionByIdCase(idColumn: Column, placements: PinPlacement[]) {
    const branches = placements.map((placement) => sql`when ${placement.id}::uuid then ${placement.pinPosition}::integer`);

    return sql<number | null>`case ${idColumn} ${sql.join(branches, sql` `)} end`;
}

function idsOfType(targets: PinTarget[], type: PinTarget['type']): string[] {
    return targets.filter((target) => target.type === type).map((target) => target.id);
}

function pinKey(target: PinTarget): string {
    return `${target.type}:${target.id}`;
}
