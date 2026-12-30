import { and, count, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import type { ItemCount, ItemCountsResponse } from '@frontpage/shared';
import type { Database } from '../../db';
import { categories } from '../categories/categories.schema';
import { assertOwnCategory } from '../categories/categories.queries';
import { assertFollowsFeed } from '../subscriptions/subscriptions.queries';
import { subscriptions } from '../subscriptions/subscriptions.schema';
import { itemReadStates, items } from './items.schema';
import type { ItemRef, ItemScope } from './items.types';

/**
 * Picks the item an address names, by its id or by its short id (both unique indexes).
 *
 * @param ref - The item's id or short id.
 * @returns The condition.
 */
export function itemMatch(ref: ItemRef): SQL {
    return 'id' in ref ? eq(items.id, ref.id) : eq(items.shortId, ref.shortId);
}

/** An item's state without a mark of its own: read if first seen before the reader's cutoff. Needs `subscriptions`. */
export const READ_BY_CUTOFF = sql<boolean>`(${subscriptions.readCutoff} is not null and ${items.firstSeenAt} < ${subscriptions.readCutoff})`;

/**
 * Whether an item is read: the reader's own mark either way, else by the cutoff. Needs `subscriptions` and a LEFT
 * JOINed `item_read_states`; never call .mapWith() on it or READ_BY_CUTOFF, which would change it for every query.
 */
export const IS_READ = sql<boolean>`coalesce(${itemReadStates.isRead}, ${READ_BY_CUTOFF})`;

const EMPTY_COUNT: ItemCount = { items: 0, unread: 0 };

/**
 * The reader's item and unread counts, the ones the sidebar and every list agree on.
 *
 * @param db - Database to read.
 * @param userId - The signed-in reader; every query is scoped to them.
 * @returns The total, each category in sidebar order with zeros included (then Uncategorized when a feed has no
 * category), and each followed feed.
 */
export async function countItems(db: Database, userId: string): Promise<ItemCountsResponse> {
    const [feedCounts, readerCategories] = await Promise.all([
        selectFeedCounts(db, userId),
        db.select({ id: categories.id }).from(categories).where(eq(categories.userId, userId)).orderBy(categories.position, categories.id),
    ]);

    return sumCounts(feedCounts, readerCategories.map((category) => category.id));
}

/**
 * Adds up feeds' counts per category and in total. A guest's counts use it too.
 *
 * @param feedCounts - Each feed's counts, with its category.
 * @param categoryIds - The categories to answer with, in order, even with nothing in them.
 * @returns The total; each category in that order, then any other one a feed is in (Uncategorized); and the feeds as given.
 */
export function sumCounts(feedCounts: ItemCountsResponse['feeds'], categoryIds: readonly string[]): ItemCountsResponse {
    const total: ItemCount = { ...EMPTY_COUNT };
    // A Map keeps insertion order: the categories first, then Uncategorized (null), added only when a feed has no category.
    const byCategory = new Map<string | null, ItemCount>(categoryIds.map((id) => [id, EMPTY_COUNT]));

    for (const feed of feedCounts) {
        const sum = byCategory.get(feed.categoryId) ?? EMPTY_COUNT;

        byCategory.set(feed.categoryId, { items: sum.items + feed.items, unread: sum.unread + feed.unread });
        total.items += feed.items;
        total.unread += feed.unread;
    }

    return {
        total,
        categories: [...byCategory].map(([categoryId, sum]) => ({ categoryId, ...sum })),
        feeds: feedCounts,
    };
}

/**
 * The item and unread counts of the reader's followed feeds.
 *
 * @param db - Database to read.
 * @param userId - The signed-in reader; every query is scoped to them.
 * @param feedIds - Only these feeds; all of them when omitted.
 * @returns One row per feed, with its category, in feed order.
 */
export function selectFeedCounts(db: Database, userId: string, feedIds?: string[]): Promise<ItemCountsResponse['feeds']> {
    return db
        .select({
            feedId: subscriptions.feedId,
            categoryId: subscriptions.categoryId,
            // count(items.id), not count(*): a feed with no items still has one row from the LEFT JOIN, with a null id.
            items: count(items.id),
            unread: sql<number>`count(${items.id}) filter (where not ${IS_READ})`.mapWith(Number),
        })
        .from(subscriptions)
        .leftJoin(items, eq(items.feedId, subscriptions.feedId))
        .leftJoin(itemReadStates, readStateJoin(userId))
        .where(and(eq(subscriptions.userId, userId), feedIds ? inArray(subscriptions.feedId, feedIds) : undefined))
        .groupBy(subscriptions.id)
        .orderBy(subscriptions.feedId);
}

/**
 * Checks a list's scope is the reader's. Only needed for an empty page, since lists start from the reader's
 * subscriptions; "All" and Uncategorized always belong to them.
 *
 * @param db - Database to read.
 * @param userId - The signed-in reader.
 * @param scope - The list's scope.
 * @throws {NotFoundError} `category_not_found` / `feed_not_found` (404) for a category or feed that isn't the reader's.
 */
export async function assertScopeBelongsToReader(db: Database, userId: string, scope: ItemScope): Promise<void> {
    if (scope.kind === 'category' && scope.categoryId !== null) {
        await assertOwnCategory(db, userId, scope.categoryId);

        return;
    }

    if (scope.kind === 'feed')
        await assertFollowsFeed(db, userId, scope.feedId);
}

/**
 * The filter on the reader's subscriptions for a scope.
 *
 * @param scope - One feed, one category, Uncategorized, or everything.
 * @returns The condition, or undefined for everything.
 */
export function scopeCondition(scope: ItemScope): SQL | undefined {
    switch (scope.kind) {
        case 'all':
            return undefined;
        case 'feed':
            return eq(subscriptions.feedId, scope.feedId);
        case 'category':
            return scope.categoryId === null ? isNull(subscriptions.categoryId) : eq(subscriptions.categoryId, scope.categoryId);
    }
}

/**
 * The join condition for the reader's own read mark on an item, which IS_READ needs LEFT JOINed.
 *
 * @param userId - The signed-in reader.
 * @returns The ON condition.
 */
export function readStateJoin(userId: string): SQL | undefined {
    return and(eq(itemReadStates.itemId, items.id), eq(itemReadStates.userId, userId));
}
