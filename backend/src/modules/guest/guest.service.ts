import { and, count, eq, inArray, sql } from 'drizzle-orm';
import type { GuestFeedSummary, ItemCount, ItemCountsResponse, ItemOrder, ItemListResponse, ItemResponse } from '@frontpage/shared';
import { CATALOGUE } from '@frontpage/shared/catalogue';
import { GUEST_WINDOW_DAYS, slugify } from '@frontpage/shared';
import type { Database } from '../../db';
import { databaseNow, microsecondUtcText } from '../../db/time';
import { NotFoundError } from '../../errors';
import { iconLink } from '../images/images.links';
import { readImageSizes } from '../images/images.sizes';
import { feeds, starterFeeds } from '../feeds/feeds.schema';
import { FEED_HEALTH_COLUMNS } from '../feeds/feeds.health';
import { resolveUrl } from '../../lib/feed/urls';
import { encodeCursor } from '../items/items.cursor';
import { items } from '../items/items.schema';
import { feedHasPictures, KEYSET, SUMMARY_COLUMNS, toItemDetail, toItemNeighbour, toItemSummary } from '../items/items.service';
import { itemMatch } from '../items/items.queries';
import type { ItemRef } from '../items/items.types';
import type { GuestListQuery, GuestScope } from './guest.types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Failed checks in a row that make a catalogue feed failing; no time limit, unlike a reader's "needs attention". */
export const FAILING_AFTER = 5;

const CATALOGUE_CATEGORY_IDS = CATALOGUE.map((category) => category.id);

// Not a row left in a category the catalogue dropped: those stay until the next `seed:guest --apply`.
const IN_CATALOGUE = inArray(starterFeeds.categoryId, CATALOGUE_CATEGORY_IDS);

// The catalogue's site URLs by feed URL (how the catalogue sync matches feeds), for feeds not refreshed yet.
const CATALOGUE_SITE_URLS = new Map(CATALOGUE.flatMap((category) => category.feeds.map((feed) => [feed.feedUrl, feed.siteUrl] as const)));
// By title, not URL: a feed that permanently redirects moves to a new URL, and its starter row keeps the title.
const CATALOGUE_DESCRIPTIONS = new Map(CATALOGUE.flatMap((category) => category.feeds.map((feed) => [feed.title, feed.description] as const)));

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

    if (rows.length === 0 && query.scope.kind === 'feed')
        await assertCatalogueFeed(db, query.scope.feedId);

    const lastShown = rows.length > query.limit ? rows[query.limit - 1] : undefined;
    const nextCursor = lastShown ? encodeCursor({ order: query.order, sortAt: lastShown.cursorSortAt, id: lastShown.id }) : null;
    const hasPictures = query.scope.kind === 'feed' && !query.cursor ? await feedHasPictures(db, query.scope.feedId) : null;

    return { items: rows.slice(0, query.limit).map((row) => toItemSummary(row, now)), nextCursor, asOf: asOf.toISOString(), hasPictures };
}

/**
 * One catalogue item with its full content, and the items next to it in the list it came from. Public; every item is
 * unread.
 *
 * @param db - Database to read.
 * @param ref - The item's id or short id.
 * @param scope - The list the visitor came from.
 * @param now - The time the window and its feed's health are judged at.
 * @returns The item, and the next newer and older item in the scope (null at an end, or when it isn't in the scope).
 * @throws {NotFoundError} `item_not_found` (404) unless its feed is in the catalogue and it is inside the window;
 * checked first. `feed_not_found` (404) when `scope` is a feed that isn't in the catalogue.
 */
export async function getGuestItem(db: Database, ref: ItemRef, scope: GuestScope, now = new Date()): Promise<ItemResponse> {
    const since = new Date(now.getTime() - GUEST_WINDOW_DAYS * DAY_MS);
    const [found] = await db
        .select({
            feedId: feeds.id,
            feedTitle: feeds.title,
            feedLanguage: feeds.language,
            customTitle: starterFeeds.title,
            iconHash: feeds.iconHash,
            categoryId: starterFeeds.categoryId,
            ...FEED_HEALTH_COLUMNS,
            ...SUMMARY_COLUMNS,
            isRead: sql<boolean>`false`,
            contentHtml: items.contentHtml,
            repeatedBlocks: feeds.repeatedBlocks,
            imageAlts: items.imageAlts,
            updatedAt: items.updatedAt,
            cursorSortAt: microsecondUtcText(items.sortAt),
        })
        .from(items)
        .innerJoin(starterFeeds, eq(starterFeeds.feedId, items.feedId))
        .innerJoin(feeds, eq(feeds.id, items.feedId))
        .where(and(itemMatch(ref), IN_CATALOGUE, sql`${items.sortAt} >= ${since.toISOString()}::timestamptz`));
    const row = found && withFeedSlug(found);

    if (!row)
        throw new NotFoundError('item_not_found', 'Item not found');

    const inScope = scope.kind === 'all' || (scope.kind === 'feed' ? row.feedId === scope.feedId : row.categoryId === scope.categoryId);

    // An item in the scope proves the feed is in the catalogue; otherwise check it, as the list does.
    if (!inScope && scope.kind === 'feed')
        await assertCatalogueFeed(db, scope.feedId);

    const neighbour = async (order: ItemOrder) => {
        const [next] = await selectGuestPage(db, { scope, order, limit: 1, cursor: { order, sortAt: row.cursorSortAt, id: row.id } }, since);

        return next ? toItemNeighbour(next) : null;
    };
    const [newer, older, imageSizes] = await Promise.all([
        inScope ? neighbour('oldest') : null,
        inScope ? neighbour('newest') : null,
        readImageSizes(db, row.contentHtml),
    ]);

    return { item: toItemDetail(row, imageSizes, now), newer, older };
}

/**
 * Checks that a feed is in the guest catalogue.
 *
 * @param db - Database to read.
 * @param feedId - The feed's id.
 * @throws {NotFoundError} `feed_not_found` (404) when it isn't.
 */
async function assertCatalogueFeed(db: Database, feedId: string) {
    const [starter] = await db.select({ feedId: starterFeeds.feedId }).from(starterFeeds).where(and(eq(starterFeeds.feedId, feedId), IN_CATALOGUE));

    if (!starter)
        throw new NotFoundError('feed_not_found', 'Feed not found');
}

/**
 * The starter rows a scope covers.
 *
 * @param scope - The list's scope.
 * @returns The WHERE condition; none for the whole catalogue.
 */
function guestScopeCondition(scope: GuestScope) {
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
async function selectGuestPage(db: Database, query: GuestListQuery, since: Date) {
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

    const rows = await db
        .select({
            feedId: feeds.id,
            feedTitle: feeds.title,
            feedLanguage: feeds.language,
            customTitle: starterFeeds.title,
            iconHash: feeds.iconHash,
            categoryId: starterFeeds.categoryId,
            ...FEED_HEALTH_COLUMNS,
            id: feedItems.id,
            shortId: feedItems.shortId,
            title: feedItems.title,
            url: feedItems.url,
            author: feedItems.author,
            summary: feedItems.summary,
            imageUrl: feedItems.imageUrl,
            publishedAt: feedItems.publishedAt,
            sortAt: feedItems.sortAt,
            firstSeenAt: feedItems.firstSeenAt,
            hasFullContent: feedItems.hasFullContent,
            isLinkOnly: feedItems.isLinkOnly,
            discussionUrl: feedItems.discussionUrl,
            isRead: feedItems.isRead,
            cursorSortAt: microsecondUtcText(feedItems.sortAt),
        })
        .from(starterFeeds)
        .innerJoin(feeds, eq(feeds.id, starterFeeds.feedId))
        .crossJoinLateral(feedItems)
        .where(and(IN_CATALOGUE, guestScopeCondition(query.scope)))
        .orderBy(direction(feedItems.sortAt), direction(feedItems.id))
        .limit(pageSize);

    return rows.map(withFeedSlug);
}

/**
 * A catalogue row with its feed's address part: the catalogue title slugged, as GET /api/guest/feeds gives it.
 *
 * @param row - A row whose `customTitle` is the catalogue title.
 * @returns The row with `feedSlug`.
 */
function withFeedSlug<T extends { customTitle: string }>(row: T): T & { feedSlug: string } {
    return { ...row, feedSlug: slugify(row.customTitle, 'feed') };
}

/**
 * The catalogue's item counts for a guest: items in the window, and "unread" as first seen since `since`. Same shape
 * as the reader's counts.
 *
 * @param db - Database to read.
 * @param since - When the visitor last looked, from {@link parseGuestCountsQuery}.
 * @param now - The time the window starts from.
 * @returns The total, every catalogue category in catalogue order (zeros included) and each catalogue feed.
 */
export async function countGuestItems(db: Database, since: Date, now = new Date()): Promise<ItemCountsResponse> {
    const windowStart = new Date(now.getTime() - GUEST_WINDOW_DAYS * DAY_MS);
    const feedCounts = await db
        .select({
            feedId: starterFeeds.feedId,
            categoryId: starterFeeds.categoryId,
            // count(items.id), not count(*): a feed with no items still has one row from the LEFT JOIN, with a null id.
            items: count(items.id),
            unread: sql<number>`count(${items.id}) filter (where ${items.firstSeenAt} >= ${since.toISOString()}::timestamptz)`.mapWith(Number),
        })
        .from(starterFeeds)
        .leftJoin(items, and(eq(items.feedId, starterFeeds.feedId), sql`${items.sortAt} >= ${windowStart.toISOString()}::timestamptz`))
        .where(IN_CATALOGUE)
        .groupBy(starterFeeds.feedId)
        .orderBy(starterFeeds.feedId);

    const total: ItemCount = { items: 0, unread: 0 };
    const byCategory = new Map<string | null, ItemCount>(CATALOGUE_CATEGORY_IDS.map((id) => [id, { items: 0, unread: 0 }]));

    for (const feed of feedCounts) {
        const sum = byCategory.get(feed.categoryId) ?? { items: 0, unread: 0 };

        byCategory.set(feed.categoryId, { items: sum.items + feed.items, unread: sum.unread + feed.unread });
        total.items += feed.items;
        total.unread += feed.unread;
    }

    return { total, categories: [...byCategory].map(([categoryId, sum]) => ({ categoryId, ...sum })), feeds: feedCounts };
}

/**
 * The catalogue's feeds, in catalogue order (categories, then each one's feeds), under the catalogue's titles.
 *
 * @param db - Database to read.
 * @returns Each feed with its category slug, site URL, icon link (content-addressed, null when it has none), the
 * catalogue's description and whether it is failing. The site URL is the feed's own, else the catalogue's, and null
 * unless it is a web URL.
 */
export async function listGuestFeeds(db: Database): Promise<GuestFeedSummary[]> {
    const rows = await db
        .select({
            id: feeds.id,
            title: starterFeeds.title,
            categoryId: starterFeeds.categoryId,
            url: feeds.url,
            siteUrl: feeds.siteUrl,
            iconHash: feeds.iconHash,
            consecutiveFailures: feeds.consecutiveFailures,
        })
        .from(starterFeeds)
        .innerJoin(feeds, eq(feeds.id, starterFeeds.feedId))
        .where(IN_CATALOGUE)
        .orderBy(starterFeeds.position, starterFeeds.feedId);

    // `position` counts within a category, so the catalogue's category order comes first (the sort is stable).
    const byCategory = (row: { categoryId: string }) => CATALOGUE_CATEGORY_IDS.indexOf(row.categoryId);

    return rows
        .sort((a, b) => byCategory(a) - byCategory(b))
        .map(({ id, title, categoryId, url, siteUrl, iconHash, consecutiveFailures }) => ({
            id,
            title,
            slug: slugify(title, 'feed'),
            categoryId,
            siteUrl: resolveUrl(siteUrl ?? CATALOGUE_SITE_URLS.get(url)),
            iconUrl: iconLink(id, iconHash),
            description: CATALOGUE_DESCRIPTIONS.get(title) ?? '',
            isFailing: consecutiveFailures >= FAILING_AFTER,
        }));
}
