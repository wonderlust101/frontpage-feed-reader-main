// Keyset pagination: a LATERAL subquery reads at most limit+1 items per followed feed in index order, so page 50 costs
// the same as page 1. Queries start from the reader's subscriptions, so only an empty page needs an ownership check.

import { and, asc, desc, eq, not, sql } from 'drizzle-orm';
import type { ItemDetail, ItemListResponse, ItemSummary } from '@frontpage/shared';
import type { Database } from '../../db';
import { databaseNow, microsecondUtcText } from '../../db/time';
import { feedIconUrl } from '../../lib/feed';
import { NotFoundError } from '../../errors';
import { feeds } from '../feeds/feeds.schema';
import { deriveRowHealth, FEED_HEALTH_COLUMNS } from '../subscriptions/subscriptions.health';
import { subscriptions } from '../subscriptions/subscriptions.schema';
import { encodeCursor } from './items.cursor';
import { assertScopeBelongsToReader, IS_READ, readStateJoin, scopeCondition } from './items.queries';
import { itemReadStates, items } from './items.schema';
import type { ItemListQuery } from './items.types';

type PageRow = Awaited<ReturnType<typeof selectPage>>[number];
type SummaryRow = Omit<PageRow, 'cursorSortAt'>;

// How each order sorts, and which side of the cursor the next page is on.
const KEYSET = {
    newest: { direction: desc, after: sql.raw('<') },
    oldest: { direction: asc, after: sql.raw('>') },
} as const;

// What a list row or the item says about its feed, through the reader's subscription (custom title, category).
const FEED_COLUMNS = {
    feedId: feeds.id,
    feedTitle: feeds.title,
    customTitle: subscriptions.customTitle,
    feedImageUrl: feeds.imageUrl,
    siteUrl: feeds.siteUrl,
    categoryId: subscriptions.categoryId,
    ...FEED_HEALTH_COLUMNS,
};

// The item's own columns for a list row. Never content_html: lists don't need it, and leaving it out keeps Postgres from reading it.
const SUMMARY_COLUMNS = {
    id: items.id,
    title: items.title,
    url: items.url,
    author: items.author,
    summary: items.summary,
    imageUrl: items.imageUrl,
    publishedAt: items.publishedAt,
    sortAt: items.sortAt,
    hasFullContent: items.hasFullContent,
};

// Throws `feed_not_found` or `category_not_found` (404) when the page is empty because the scope isn't the reader's.
export async function listItems(db: Database, userId: string, query: ItemListQuery, now = new Date()): Promise<ItemListResponse> {
    // The clock before the page: an item that arrives in between then stays unread after "mark all", never the reverse.
    const asOf = await databaseNow(db);
    const rows = await selectPage(db, userId, query);

    if (rows.length === 0)
        await assertScopeBelongsToReader(db, userId, query.scope);

    // selectPage reads one row more than a page: if it came back, there is a next page, starting after the page's last item.
    const lastShown = rows.length > query.limit ? rows[query.limit - 1] : undefined;
    const nextCursor = lastShown ? encodeCursor({ order: query.order, sortAt: lastShown.cursorSortAt, id: lastShown.id }) : null;

    return { items: rows.slice(0, query.limit).map((row) => toItemSummary(row, now)), nextCursor, asOf: asOf.toISOString() };
}

// Reading it doesn't mark it read. Throws `not_found` (404) unless the reader follows the item's feed.
export async function getItem(db: Database, userId: string, id: string, now = new Date()): Promise<ItemDetail> {
    const [row] = await db
        .select({ ...FEED_COLUMNS, ...SUMMARY_COLUMNS, isRead: IS_READ, contentHtml: items.contentHtml, updatedAt: items.updatedAt })
        .from(items)
        .innerJoin(subscriptions, and(eq(subscriptions.feedId, items.feedId), eq(subscriptions.userId, userId)))
        .innerJoin(feeds, eq(feeds.id, items.feedId))
        .leftJoin(itemReadStates, readStateJoin(userId))
        .where(eq(items.id, id));

    if (!row)
        throw new NotFoundError('not_found', 'Item not found');

    return { ...toItemSummary(row, now), contentHtml: row.contentHtml, updatedAt: row.updatedAt?.toISOString() ?? null };
}

// Each row carries its sort time as microsecond text for the cursor.
function selectPage(db: Database, userId: string, query: ItemListQuery) {
    const { direction, after } = KEYSET[query.order];
    const { cursor } = query;
    const pageSize = query.limit + 1;

    const feedItems = db
        .select({ ...SUMMARY_COLUMNS, isRead: IS_READ.as('is_read') })
        .from(items)
        .leftJoin(itemReadStates, readStateJoin(userId))
        .where(
            and(
                eq(items.feedId, subscriptions.feedId),
                // Compares (sort time, id) as a pair, so items with the same time are split by id. The time stays text: a JS Date would round it.
                cursor ? sql`(${items.sortAt}, ${items.id}) ${after} (${cursor.sortAt}::timestamptz, ${cursor.id}::uuid)` : undefined,
                query.unreadOnly ? not(IS_READ) : undefined,
            ),
        )
        .orderBy(direction(items.sortAt), direction(items.id))
        .limit(pageSize)
        .as('feed_items');

    return db
        .select({
            ...FEED_COLUMNS,
            id: feedItems.id,
            title: feedItems.title,
            url: feedItems.url,
            author: feedItems.author,
            summary: feedItems.summary,
            imageUrl: feedItems.imageUrl,
            publishedAt: feedItems.publishedAt,
            sortAt: feedItems.sortAt,
            hasFullContent: feedItems.hasFullContent,
            isRead: feedItems.isRead,
            cursorSortAt: microsecondUtcText(feedItems.sortAt),
        })
        .from(subscriptions)
        .innerJoin(feeds, eq(feeds.id, subscriptions.feedId))
        .crossJoinLateral(feedItems)
        .where(and(eq(subscriptions.userId, userId), scopeCondition(query.scope)))
        .orderBy(direction(feedItems.sortAt), direction(feedItems.id))
        .limit(pageSize);
}

// A list or item row as the API sends it: the feed under the reader's title for it, with its icon and health at `now`; ISO dates.
function toItemSummary(row: SummaryRow, now: Date): ItemSummary {
    return {
        id: row.id,
        feed: {
            id: row.feedId,
            title: row.customTitle ?? row.feedTitle,
            iconUrl: feedIconUrl(row.feedImageUrl, row.siteUrl),
            categoryId: row.categoryId,
            health: deriveRowHealth(row, now),
        },
        title: row.title,
        url: row.url,
        author: row.author,
        summary: row.summary,
        imageUrl: row.imageUrl,
        publishedAt: row.publishedAt?.toISOString() ?? null,
        sortAt: row.sortAt.toISOString(),
        hasFullContent: row.hasFullContent,
        isRead: row.isRead,
    };
}
