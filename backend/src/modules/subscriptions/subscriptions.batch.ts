// Each batch is one transaction that locks categories before subscriptions, and subscriptions in feed order, like every
// other write, so two of them can't deadlock.

import { and, eq, inArray, notExists, or, sql } from 'drizzle-orm';
import {
    MAX_SUBSCRIPTIONS,
    MAX_UNDO_ENTRIES,
    slugify,
    type MoveSubscriptionsRequest,
    type RemovedSubscription,
    type RemoveSubscriptionsResponse,
    type RestoreSubscriptionsResponse,
    type SetLayoutsRequest,
    type SetLayoutsResponse,
    type SubscriptionUndo,
} from '@frontpage/shared';
import type { Database, Transaction } from '../../db';
import { microsecondUtcText } from '../../db/time';
import { categories } from '../categories/categories.schema';
import { lockOwnCategory } from '../categories/categories.queries';
import { feeds } from '../feeds/feeds.schema';
import { itemReadStates, items } from '../items/items.schema';
import { restoredPinPositions } from '../pins/pins.queries';
import { subscriptionNotFoundError, takenSubscriptionSlugs } from './subscriptions.queries';
import { isFreeSlug, pickFreeSlug } from '../../lib/slug';
import { findSubscriptions, subscriptionLimitError } from './subscriptions.service';
import { subscriptions } from './subscriptions.schema';

type RestoreFailure = RestoreSubscriptionsResponse['failed'][number];

/**
 * Moves several of the reader's subscriptions to one category, all or none.
 *
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param request - The subscription ids, and the category (null = Uncategorized).
 * @throws {NotFoundError} `subscription_not_found` (404), moving none, unless every id is the reader's;
 * `category_not_found` (404) for a category that isn't theirs.
 */
export async function moveSubscriptions(db: Database, userId: string, { ids, categoryId }: MoveSubscriptionsRequest): Promise<void> {
    await db.transaction(async (tx) => {
        // Categories before subscriptions (the lock order); held until we commit, so it can't be deleted before the update.
        if (categoryId)
            await lockOwnCategory(tx, userId, categoryId);

        await lockOwnSubscriptions(tx, userId, ids);
        await tx
            .update(subscriptions)
            .set({ categoryId })
            .where(and(eq(subscriptions.userId, userId), inArray(subscriptions.id, ids)));
    });
}

/**
 * Sets the layout of several of the reader's subscriptions. One unfollowed meanwhile is skipped, not refused.
 *
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param request - The subscription ids, and the layout (null = the category's).
 * @returns The ids it changed.
 */
export async function setLayouts(db: Database, userId: string, { ids, layout }: SetLayoutsRequest): Promise<SetLayoutsResponse> {
    return db.transaction(async (tx) => {
        const own = and(eq(subscriptions.userId, userId), inArray(subscriptions.id, ids));

        await tx.select({ id: subscriptions.id }).from(subscriptions).where(own).orderBy(subscriptions.feedId).for('update');

        const updated = await tx.update(subscriptions).set({ layout }).where(own).returning({ id: subscriptions.id });

        return { updated: updated.map((row) => row.id) };
    });
}

/**
 * Removes several of the reader's subscriptions, all or none, with the reader's read marks on those feeds. Bookmarks
 * stay, and so do the feeds and their items, for UNUSED_FEED_DAYS once nobody has them (feeds.cleanup.ts).
 *
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param ids - The subscription ids.
 * @param emptyCategoryIds - Categories to delete as well, for undoing a follow that made them: only those that are the
 * reader's and hold no feed afterwards; any other id is skipped.
 * @returns What {@link restoreSubscriptions} needs to undo it: null past MAX_UNDO_ENTRIES feeds, without the marks past as many.
 * @throws {NotFoundError} `subscription_not_found` (404), removing none, unless every id is the reader's.
 */
export async function removeSubscriptions(db: Database, userId: string, ids: string[], emptyCategoryIds: string[] = []): Promise<RemoveSubscriptionsResponse> {
    return db.transaction(async (tx) => {
        const named = and(eq(categories.userId, userId), inArray(categories.id, emptyCategoryIds));

        // Categories before subscriptions (the lock order); held, so no feed goes into one between the check and the delete.
        if (emptyCategoryIds.length > 0)
            await tx.select({ id: categories.id }).from(categories).where(named).orderBy(categories.id).for('update');

        const removed = await lockOwnSubscriptions(tx, userId, ids);

        await tx.delete(subscriptions).where(and(eq(subscriptions.userId, userId), inArray(subscriptions.id, ids)));

        // The marks were exceptions to the cutoffs just deleted, so they'd be wrong under a new subscription's.
        const feedItemIds = tx
            .select({ id: items.id })
            .from(items)
            .where(
                inArray(
                    items.feedId,
                    removed.map((subscription) => subscription.feedId),
                ),
            );
        const marks = await tx
            .delete(itemReadStates)
            .where(and(eq(itemReadStates.userId, userId), inArray(itemReadStates.itemId, feedItemIds)))
            .returning({ itemId: itemReadStates.itemId, isRead: itemReadStates.isRead });

        if (emptyCategoryIds.length > 0) {
            const feedsInside = tx.select({ id: subscriptions.id }).from(subscriptions).where(eq(subscriptions.categoryId, categories.id));

            await tx.delete(categories).where(and(named, notExists(feedsInside)));
        }

        const areMarksLost = marks.length > MAX_UNDO_ENTRIES;

        return { undo: removed.length > MAX_UNDO_ENTRIES ? null : { subscriptions: removed, marks: areMarksLost ? [] : marks }, areMarksLost };
    });
}

/**
 * Puts removed subscriptions back as they were: same ids, titles, categories, read cutoffs, pins and read marks. Safe
 * to repeat.
 *
 * @remarks The undo comes from the client, so a category that isn't the reader's becomes Uncategorized, and marks only
 * go back on items of the feeds restored here. Pins come back unpinned if pins added since leave no room.
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param undo - What the remove answered with, sent back unchanged.
 * @param now - The time to judge each feed's health at.
 * @returns The subscriptions back (repeats included), and each that couldn't come back with why.
 * @throws {ConflictError} `subscription_limit_reached` (409), restoring none, when they'd take the reader past
 * MAX_SUBSCRIPTIONS.
 */
export async function restoreSubscriptions(db: Database, userId: string, undo: SubscriptionUndo, now = new Date()): Promise<RestoreSubscriptionsResponse> {
    const entries = undo.subscriptions;
    const categoryIds = entries.flatMap((entry) => (entry.categoryId ? [entry.categoryId] : []));

    const { backIds, failed } = await db.transaction(async (tx) => {
        // The pin lock first (the lock order): an old pin position taken since the remove goes after the last pin.
        const pinPositions = await restoredPinPositions(tx, userId, entries.map((entry) => entry.pinPosition));
        const placed = entries.map((entry, index) => ({ ...entry, pinPosition: pinPositions[index] ?? null }));
        // Then categories (the lock order); held so none is deleted before the insert.
        const ownCategories =
            categoryIds.length === 0
                ? []
                : await tx
                        .select({ id: categories.id })
                        .from(categories)
                        .where(and(eq(categories.userId, userId), inArray(categories.id, categoryIds)))
                        .orderBy(categories.id)
                        .for('key share');
        // Held too: a feed merge deleting one before the insert would fail its foreign key (a 500).
        const liveFeeds = await tx
            .select({ id: feeds.id, title: feeds.title })
            .from(feeds)
            .where(
                inArray(
                    feeds.id,
                    entries.map((entry) => entry.feedId),
                ),
            )
            .orderBy(feeds.id)
            .for('key share');

        const ownCategoryIds = new Set(ownCategories.map((category) => category.id));
        const liveFeedIds = new Set(liveFeeds.map((feed) => feed.id));
        const feedTitles = new Map(liveFeeds.map((feed) => [feed.id, feed.title]));
        const inserted = await insertSubscriptions(
            tx,
            userId,
            placed.filter((entry) => liveFeedIds.has(entry.feedId)),
            ownCategoryIds,
            feedTitles,
        );
        const insertedIds = inserted.map((subscription) => subscription.id);

        // Counted after the insert, so throwing here puts none of them back.
        if (inserted.length > 0 && (await tx.$count(subscriptions, eq(subscriptions.userId, userId))) > MAX_SUBSCRIPTIONS)
            throw subscriptionLimitError();

        await restoreMarks(
            tx,
            userId,
            undo.marks,
            inserted.map((subscription) => subscription.feedId),
        );

        return classifyNotInserted(
            tx,
            userId,
            entries.filter((entry) => !insertedIds.includes(entry.id)),
            insertedIds,
            liveFeedIds,
        );
    });

    return { subscriptions: await findSubscriptions(db, userId, backIds, now), failed };
}

/**
 * Locks the reader's subscriptions with these ids, in feed order, and reads them as an undo holds them (times keep
 * Postgres's microseconds).
 *
 * @param tx - Transaction to run in; its locks are held until it commits.
 * @param userId - The signed-in reader.
 * @param ids - The subscription ids.
 * @returns The subscriptions.
 * @throws {NotFoundError} `subscription_not_found` (404) unless every id is the reader's.
 */
async function lockOwnSubscriptions(tx: Transaction, userId: string, ids: string[]): Promise<RemovedSubscription[]> {
    const rows = await tx
        .select({
            id: subscriptions.id,
            feedId: subscriptions.feedId,
            customTitle: subscriptions.customTitle,
            slug: subscriptions.slug,
            categoryId: subscriptions.categoryId,
            readCutoff: sql<string | null>`${microsecondUtcText(subscriptions.readCutoff)}`,
            createdAt: microsecondUtcText(subscriptions.createdAt),
            pinPosition: subscriptions.pinPosition,
            layout: subscriptions.layout,
        })
        .from(subscriptions)
        .where(and(eq(subscriptions.userId, userId), inArray(subscriptions.id, ids)))
        .orderBy(subscriptions.feedId)
        .for('update');

    if (rows.length !== ids.length)
        throw subscriptionNotFoundError();

    return rows;
}

/**
 * Inserts the restored subscriptions; an id or feed the reader already has (or an id someone else has) is skipped.
 *
 * @param tx - Transaction to run in.
 * @param userId - The signed-in reader.
 * @param entries - The subscriptions to put back.
 * @param ownCategoryIds - The reader's categories among those named; any other becomes Uncategorized.
 * @param feedTitles - Each live feed's own title, for a slug that has to change.
 * @returns The rows inserted.
 */
async function insertSubscriptions(
    tx: Transaction,
    userId: string,
    entries: RemovedSubscription[],
    ownCategoryIds: Set<string>,
    feedTitles: Map<string, string>,
): Promise<{ id: string; feedId: string }[]> {
    if (entries.length === 0)
        return [];

    // Each takes its old slug if still free, else the next free one its title gives; taken as they're handed out.
    const taken = await takenSubscriptionSlugs(tx, userId);
    const rows = entries.map((entry) => {
        const slug = isFreeSlug(entry.slug, taken) ? entry.slug : pickFreeSlug(slugify(entry.customTitle ?? feedTitles.get(entry.feedId) ?? '', 'feed'), taken);

        taken.add(slug);

        return {
            id: entry.id,
            userId,
            feedId: entry.feedId,
            customTitle: entry.customTitle,
            slug,
            categoryId: entry.categoryId && ownCategoryIds.has(entry.categoryId) ? entry.categoryId : null,
            // Cast by Postgres: a JS Date would drop the microseconds, and items first seen within them would change read state.
            readCutoff: entry.readCutoff === null ? null : sql`${entry.readCutoff}::timestamptz`,
            createdAt: sql`${entry.createdAt}::timestamptz`,
            pinPosition: entry.pinPosition,
            layout: entry.layout,
        };
    });

    return tx.insert(subscriptions).values(rows).onConflictDoNothing().returning({ id: subscriptions.id, feedId: subscriptions.feedId });
}

/**
 * Puts read marks back, only on items that still exist in the feeds whose subscription was just inserted: under the
 * same read cutoff they're still exceptions, so they go back as they were. One statement (unnest pairs each item with
 * its state).
 *
 * @param tx - Transaction to run in.
 * @param userId - The signed-in reader.
 * @param marks - The marks the remove deleted.
 * @param restoredFeedIds - The feeds restored just now.
 */
async function restoreMarks(tx: Transaction, userId: string, marks: SubscriptionUndo['marks'], restoredFeedIds: string[]): Promise<void> {
    if (marks.length === 0 || restoredFeedIds.length === 0)
        return;

    const itemIds = marks.map((mark) => mark.itemId);
    const isReads = marks.map((mark) => mark.isRead);

    // items.id is filtered by the list as well as joined: Postgres then fetches just those items by primary key instead
    // of every item in the restored feeds (2 ms instead of 47 for 500 marks across 50,000 items).
    await tx.execute(sql`
        insert into ${itemReadStates} (user_id, item_id, is_read)
        select ${userId}, restored.item_id, restored.is_read
        from unnest(${sql.param(itemIds)}::uuid[], ${sql.param(isReads)}::boolean[]) as restored(item_id, is_read)
        join ${items} on ${items.id} = restored.item_id
        where ${items.id} = any(${sql.param(itemIds)}::uuid[]) and ${items.feedId} = any(${sql.param(restoredFeedIds)}::uuid[])
        on conflict do nothing
    `);
}

/**
 * Why each entry that wasn't inserted didn't go in. Its id already being the reader's means a repeated restore: it's
 * back.
 *
 * @param tx - Transaction to run in.
 * @param userId - The signed-in reader.
 * @param rest - The entries not inserted.
 * @param insertedIds - The ids inserted just now.
 * @param liveFeedIds - The feeds that still exist.
 * @returns The ids back (inserted or already there), and the failures: `feed_not_found`, `already_subscribed` or
 * `subscription_exists`.
 */
async function classifyNotInserted(
    tx: Transaction,
    userId: string,
    rest: RemovedSubscription[],
    insertedIds: string[],
    liveFeedIds: Set<string>,
): Promise<{ backIds: string[]; failed: RestoreFailure[] }> {
    const backIds = [...insertedIds];
    const failed: RestoreFailure[] = [];

    if (rest.length === 0)
        return { backIds, failed };

    const existing = await tx
        .select({ id: subscriptions.id, feedId: subscriptions.feedId })
        .from(subscriptions)
        .where(
            and(
                eq(subscriptions.userId, userId),
                or(
                    inArray(
                        subscriptions.id,
                        rest.map((entry) => entry.id),
                    ),
                    inArray(
                        subscriptions.feedId,
                        rest.map((entry) => entry.feedId),
                    ),
                ),
            ),
        );
    const ownIds = new Set(existing.map((row) => row.id));
    const followedFeedIds = new Set(existing.map((row) => row.feedId));

    for (const entry of rest) {
        if (ownIds.has(entry.id)) {
            backIds.push(entry.id);
        } else if (!liveFeedIds.has(entry.feedId)) {
            failed.push({ id: entry.id, code: 'feed_not_found' });
        } else if (followedFeedIds.has(entry.feedId)) {
            failed.push({ id: entry.id, code: 'already_subscribed' });
        } else {
            failed.push({ id: entry.id, code: 'subscription_exists' });
        }
    }

    return { backIds, failed };
}
