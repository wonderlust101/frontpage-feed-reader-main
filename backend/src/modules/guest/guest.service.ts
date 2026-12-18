import { and, eq, sql } from 'drizzle-orm';
import { GUEST_WINDOW_DAYS, type ItemListResponse } from '@frontpage/shared';
import type { Database } from '../../db';
import { databaseNow, microsecondUtcText } from '../../db/time';
import { NotFoundError } from '../../errors';
import { feeds, starterFeeds } from '../feeds/feeds.schema';
import { FEED_HEALTH_COLUMNS } from '../feeds/feeds.health';
import { encodeCursor } from '../items/items.cursor';
import { items } from '../items/items.schema';
import { feedHasPictures, KEYSET, SUMMARY_COLUMNS, toItemSummary } from '../items/items.service';
import type { GuestListQuery, GuestScope } from './guest.types';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * One page of the guest catalogue's items, by keyset pagination: the last 30 days of every catalogue feed (or one
 * category or feed), all unread, under the catalogue's titles.
 *
 * @param db - Database to read.
 * @param query - The scope, order, page size and cursor.
 * @param now - The time the window and each feed's health are judged at.
 * @returns The page, the next page's cursor (null on the last page) and `asOf`, Postgres's time before the page.
 * @throws {NotFoundError} `feed_not_found` (404) when the page is empty because the feed isn't in the catalogue.
 */
export async function listGuestItems(db: Database, query: GuestListQuery, now = new Date()): Promise<ItemListResponse> {
    const asOf = await databaseNow(db);
    const rows = await selectGuestPage(db, query, new Date(now.getTime() - GUEST_WINDOW_DAYS * DAY_MS));

    if (rows.length === 0 && query.scope.kind === 'feed') {
        const [starter] = await db.select({ feedId: starterFeeds.feedId }).from(starterFeeds).where(eq(starterFeeds.feedId, query.scope.feedId));

        if (!starter)
            throw new NotFoundError('feed_not_found', 'Feed not found');
    }

    const lastShown = rows.length > query.limit ? rows[query.limit - 1] : undefined;
    const nextCursor = lastShown ? encodeCursor({ order: query.order, sortAt: lastShown.cursorSortAt, id: lastShown.id }) : null;
    const hasPictures = query.scope.kind === 'feed' && !query.cursor ? await feedHasPictures(db, query.scope.feedId) : null;

    return { items: rows.slice(0, query.limit).map((row) => toItemSummary(row, now)), nextCursor, asOf: asOf.toISOString(), hasPictures };
}

/**
 * The starter rows a scope covers.
 *
 * @param scope - The list's scope.
 * @returns The WHERE condition; none for the whole catalogue.
 */
function scopeCondition(scope: GuestScope) {
    if (scope.kind === 'feed')
        return eq(starterFeeds.feedId, scope.feedId);

    return scope.kind === 'category' ? eq(starterFeeds.categoryId, scope.categoryId) : undefined;
}

/**
 * The page's rows: limit+1 items from the window, newest or oldest first, after the cursor. Same shape as the
 * reader's `selectPage`, from `starter_feeds` instead of subscriptions.
 *
 * @param db - Database to read.
 * @param query - The list query.
 * @param since - The oldest `sort_at` the window keeps.
 * @returns The rows, each with its feed and its sort time as microsecond text for the cursor.
 */
function selectGuestPage(db: Database, query: GuestListQuery, since: Date) {
    const { direction, after } = KEYSET[query.order];
    const { cursor } = query;
    const pageSize = query.limit + 1;

    const feedItems = db
        .select({ ...SUMMARY_COLUMNS, isRead: sql<boolean>`false`.as('is_read') })
        .from(items)
        .where(
            and(
                eq(items.feedId, starterFeeds.feedId),
                sql`${items.sortAt} >= ${since.toISOString()}::timestamptz`,
                cursor ? sql`(${items.sortAt}, ${items.id}) ${after} (${cursor.sortAt}::timestamptz, ${cursor.id}::uuid)` : undefined,
            ),
        )
        .orderBy(direction(items.sortAt), direction(items.id))
        .limit(pageSize)
        .as('feed_items');

    return db
        .select({
            feedId: feeds.id,
            feedTitle: feeds.title,
            customTitle: starterFeeds.title,
            iconHash: feeds.iconHash,
            categoryId: starterFeeds.categoryId,
            ...FEED_HEALTH_COLUMNS,
            id: feedItems.id,
            title: feedItems.title,
            url: feedItems.url,
            author: feedItems.author,
            summary: feedItems.summary,
            imageUrl: feedItems.imageUrl,
            publishedAt: feedItems.publishedAt,
            sortAt: feedItems.sortAt,
            firstSeenAt: feedItems.firstSeenAt,
            hasFullContent: feedItems.hasFullContent,
            isRead: feedItems.isRead,
            cursorSortAt: microsecondUtcText(feedItems.sortAt),
        })
        .from(starterFeeds)
        .innerJoin(feeds, eq(feeds.id, starterFeeds.feedId))
        .crossJoinLateral(feedItems)
        .where(scopeCondition(query.scope))
        .orderBy(direction(feedItems.sortAt), direction(feedItems.id))
        .limit(pageSize);
}
