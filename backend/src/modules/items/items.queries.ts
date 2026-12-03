// The read rule and the counts every module agrees on: IS_READ, unread counts per feed and category, and the scope a
// list or "mark all" covers. It imports no service, so categories (sidebar counts) and read-state writes can use it.

import { and, count, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import type { ItemCount, ItemCountsResponse } from '@frontpage/shared';
import type { Database } from '../../db';
import { categories } from '../categories/categories.schema';
import { assertOwnCategory } from '../categories/categories.queries';
import { assertFollowsFeed } from '../subscriptions/subscriptions.queries';
import { subscriptions } from '../subscriptions/subscriptions.schema';
import { itemReadStates, items } from './items.schema';
import type { ItemScope } from './items.types';

// An item's state without a mark of its own: read if first seen before the reader's cutoff. Needs `subscriptions`.
export const READ_BY_CUTOFF = sql<boolean>`(${subscriptions.readCutoff} is not null and ${items.firstSeenAt} < ${subscriptions.readCutoff})`;

// Read if the reader marked it either way, else by the cutoff. Needs `subscriptions` and a LEFT JOINed
// `item_read_states`; never call .mapWith() on it or READ_BY_CUTOFF, which would change it for every query.
export const IS_READ = sql<boolean>`coalesce(${itemReadStates.isRead}, ${READ_BY_CUTOFF})`;

const EMPTY_COUNT: ItemCount = { items: 0, unread: 0 };

// Categories come in sidebar order with zeros included, then Uncategorized when a feed has no category.
export async function countItems(db: Database, userId: string): Promise<ItemCountsResponse> {
    const [feedCounts, readerCategories] = await Promise.all([
        selectFeedCounts(db, userId),
        db.select({ id: categories.id }).from(categories).where(eq(categories.userId, userId)).orderBy(categories.position, categories.id),
    ]);

    const total: ItemCount = { ...EMPTY_COUNT };
    // A Map keeps insertion order: the categories first, then Uncategorized (null), added only when a feed has no category.
    const byCategory = new Map<string | null, ItemCount>(readerCategories.map((category) => [category.id, EMPTY_COUNT]));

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

// One row per followed feed with its item and unread counts, in feed order; `feedIds` limits it to those feeds.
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

// Only needed for an empty page: lists start from the reader's subscriptions. "All" and Uncategorized always belong to the reader.
export async function assertScopeBelongsToReader(db: Database, userId: string, scope: ItemScope): Promise<void> {
    if (scope.kind === 'category' && scope.categoryId !== null) {
        await assertOwnCategory(db, userId, scope.categoryId);

        return;
    }

    if (scope.kind === 'feed')
        await assertFollowsFeed(db, userId, scope.feedId);
}

// The filter on the reader's subscriptions for a scope: one feed, one category, Uncategorized (no category), or none for all.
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

// The reader's own read mark on the item, if any; IS_READ needs it LEFT JOINed.
export function readStateJoin(userId: string): SQL | undefined {
    return and(eq(itemReadStates.itemId, items.id), eq(itemReadStates.userId, userId));
}
