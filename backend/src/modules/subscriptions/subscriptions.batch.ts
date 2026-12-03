// Several of a reader's subscriptions in one request: move and remove are all or nothing, restore puts back what it can.
// Each is one transaction that locks categories before subscriptions, and subscriptions in feed order, like every other
// write, so two of them can't deadlock.

import { and, eq, inArray, or, sql } from 'drizzle-orm';
import {
    MAX_SUBSCRIPTIONS,
    MAX_UNDO_ENTRIES,
    type MoveSubscriptionsRequest,
    type RemovedSubscription,
    type RemoveSubscriptionsResponse,
    type RestoreSubscriptionsResponse,
    type SubscriptionUndo,
} from '@frontpage/shared';
import type { Database, Transaction } from '../../db';
import { microsecondUtcText } from '../../db/time';
import { categories } from '../categories/categories.schema';
import { lockOwnCategory } from '../categories/categories.queries';
import { feeds } from '../feeds/feeds.schema';
import { itemReadStates, items } from '../items/items.schema';
import { pinsStillFit } from '../pins/pins.queries';
import { findSubscriptions, subscriptionLimitError, subscriptionNotFoundError } from './subscriptions.service';
import { subscriptions } from './subscriptions.schema';

type RestoreFailure = RestoreSubscriptionsResponse['failed'][number];

// Throws `not_found` (404), moving none, unless every id is the reader's; `category_not_found` (404) for a category that
// isn't theirs.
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

// Also deletes the reader's read marks on those feeds; bookmarks, the feeds and their items stay. Throws `not_found`
// (404), removing none, unless every id is theirs. Answers with what restoreSubscriptions needs to undo it (null past
// MAX_UNDO_ENTRIES feeds or marks).
export async function removeSubscriptions(db: Database, userId: string, ids: string[]): Promise<RemoveSubscriptionsResponse> {
    return db.transaction(async (tx) => {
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

        const isTooLargeToUndo = removed.length > MAX_UNDO_ENTRIES || marks.length > MAX_UNDO_ENTRIES;

        return { undo: isTooLargeToUndo ? null : { subscriptions: removed, marks } };
    });
}

// Puts removed subscriptions back as they were: same ids, titles, categories, read cutoffs and read marks. One that
// can't come back is listed in `failed`; the rest are restored. Safe to repeat. The undo comes from the client, so a
// category that isn't the reader's becomes Uncategorized, and marks only go back on items of the feeds restored here.
export async function restoreSubscriptions(db: Database, userId: string, undo: SubscriptionUndo, now = new Date()): Promise<RestoreSubscriptionsResponse> {
    const entries = undo.subscriptions;
    const categoryIds = entries.flatMap((entry) => (entry.categoryId ? [entry.categoryId] : []));

    const { backIds, failed } = await db.transaction(async (tx) => {
        // Pinned ones come back unpinned if pins added since the remove leave no room.
        const canKeepPins = await pinsStillFit(tx, userId, entries.filter((entry) => entry.pinPosition !== null).length);
        // Then categories (the lock order); held so none is deleted before the insert.
        const ownCategories =
            categoryIds.length === 0
                ? []
                : await tx
                        .select({ id: categories.id })
                        .from(categories)
                        .where(and(eq(categories.userId, userId), inArray(categories.id, categoryIds)))
                        .for('key share');
        // Held too: a feed merge deleting one before the insert would fail its foreign key (a 500).
        const liveFeeds = await tx
            .select({ id: feeds.id })
            .from(feeds)
            .where(
                inArray(
                    feeds.id,
                    entries.map((entry) => entry.feedId),
                ),
            )
            .for('key share');

        const ownCategoryIds = new Set(ownCategories.map((category) => category.id));
        const liveFeedIds = new Set(liveFeeds.map((feed) => feed.id));
        const inserted = await insertSubscriptions(
            tx,
            userId,
            entries.filter((entry) => liveFeedIds.has(entry.feedId)).map((entry) => (canKeepPins ? entry : { ...entry, pinPosition: null })),
            ownCategoryIds,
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

// The reader's subscriptions with these ids, locked in feed order and read as an undo holds them (times keep Postgres's
// microseconds). Throws `not_found` (404) unless every id is theirs.
async function lockOwnSubscriptions(tx: Transaction, userId: string, ids: string[]): Promise<RemovedSubscription[]> {
    const rows = await tx
        .select({
            id: subscriptions.id,
            feedId: subscriptions.feedId,
            customTitle: subscriptions.customTitle,
            categoryId: subscriptions.categoryId,
            readCutoff: sql<string | null>`${microsecondUtcText(subscriptions.readCutoff)}`,
            createdAt: microsecondUtcText(subscriptions.createdAt),
            pinPosition: subscriptions.pinPosition,
        })
        .from(subscriptions)
        .where(and(eq(subscriptions.userId, userId), inArray(subscriptions.id, ids)))
        .orderBy(subscriptions.feedId)
        .for('update');

    if (rows.length !== ids.length)
        throw subscriptionNotFoundError();

    return rows;
}

// Returns the rows inserted; an id or feed the reader already has (or an id someone else has) is skipped.
async function insertSubscriptions(
    tx: Transaction,
    userId: string,
    entries: RemovedSubscription[],
    ownCategoryIds: Set<string>,
): Promise<{ id: string; feedId: string }[]> {
    if (entries.length === 0)
        return [];

    const rows = entries.map((entry) => ({
        id: entry.id,
        userId,
        feedId: entry.feedId,
        customTitle: entry.customTitle,
        categoryId: entry.categoryId && ownCategoryIds.has(entry.categoryId) ? entry.categoryId : null,
        // Cast by Postgres: a JS Date would drop the microseconds, and items first seen within them would change read state.
        readCutoff: entry.readCutoff === null ? null : sql`${entry.readCutoff}::timestamptz`,
        createdAt: sql`${entry.createdAt}::timestamptz`,
        pinPosition: entry.pinPosition,
    }));

    return tx.insert(subscriptions).values(rows).onConflictDoNothing().returning({ id: subscriptions.id, feedId: subscriptions.feedId });
}

// Only on items that still exist, in the feeds whose subscription was inserted just now. Under the same read cutoff
// they're still exceptions, so they go back as they were. One statement: unnest pairs each item with its state.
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

// Why each entry that wasn't inserted didn't go in. Its id already being the reader's means a repeated restore: it's back.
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
