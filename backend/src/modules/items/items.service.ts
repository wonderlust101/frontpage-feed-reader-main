import { and, asc, desc, eq, gt, isNull, sql, type SQL, type SQLWrapper } from 'drizzle-orm';
import type { ItemDetail, ItemListResponse, ItemNeighbour, ItemResponse, ItemSummary } from '@frontpage/shared';
import type { Database } from '../../db';
import { databaseNow, microsecondUtcText } from '../../db/time';
import { NotFoundError } from '../../errors';
import { feeds } from '../feeds/feeds.schema';
import { deriveRowHealth, FEED_HEALTH_COLUMNS } from '../feeds/feeds.health';
import { iconLink, prepareArticleHtml, proxiedLink } from '../images/images.links';
import { readImageSizes } from '../images/images.sizes';
import { hasNothingToRead } from '../../lib/feed/nothing-to-read';
import type { FrameSize } from '../../lib/images/process';
import { subscriptions } from '../subscriptions/subscriptions.schema';
import { encodeCursor } from './items.cursor';
import { assertScopeBelongsToReader, IS_READ, itemMatch, readStateJoin, scopeCondition } from './items.queries';
import { itemReadStates, items } from './items.schema';
import type { ItemListQuery, ItemRef, ItemScope } from './items.types';

type PageRow = Awaited<ReturnType<typeof selectPage>>[number];
type SummaryRow = Omit<PageRow, 'cursorSortAt'>;
type ListColumn = keyof typeof SUMMARY_COLUMNS | 'isRead';

// How each order sorts, and which side of the cursor the next page is on.
export const KEYSET = {
    newest: { direction: desc, after: sql.raw('<') },
    oldest: { direction: asc, after: sql.raw('>') },
} as const;

const FEED_COLUMNS = {
    feedId: feeds.id,
    feedTitle: feeds.title,
    feedLanguage: feeds.language,
    customTitle: subscriptions.customTitle,
    feedSlug: subscriptions.slug,
    iconHash: feeds.iconHash,
    categoryId: subscriptions.categoryId,
    ...FEED_HEALTH_COLUMNS,
};

// The item's own columns for a list row. Never content_html: lists don't need it, and leaving it out keeps Postgres from reading it.
export const SUMMARY_COLUMNS = {
    id: items.id,
    shortId: items.shortId,
    title: items.title,
    url: items.url,
    author: items.author,
    summary: items.summary,
    imageUrl: items.imageUrl,
    publishedAt: items.publishedAt,
    sortAt: items.sortAt,
    firstSeenAt: items.firstSeenAt,
    hasFullContent: items.hasFullContent,
    isLinkOnly: items.isLinkOnly,
    discussionUrl: items.discussionUrl,
};

/**
 * What a page selects from the LATERAL subquery that reads each feed's items: every {@link SUMMARY_COLUMNS} column, the
 * read state, and the sort time as the cursor needs it. The reader's and the guest's pages share it.
 *
 * @param feedItems - The subquery, which selected SUMMARY_COLUMNS and `isRead`.
 * @returns Its columns, for the outer select.
 */
export function pageColumns<Items extends Record<ListColumn, SQLWrapper>>(feedItems: Items): Pick<Items, ListColumn> & { cursorSortAt: SQL<string> } {
    const names = [...Object.keys(SUMMARY_COLUMNS), 'isRead'] as ListColumn[];
    const columns = Object.fromEntries(names.map((name) => [name, feedItems[name]])) as Pick<Items, ListColumn>;

    return { ...columns, cursorSortAt: microsecondUtcText(feedItems.sortAt) };
}

/**
 * One page of the reader's items, by keyset pagination.
 *
 * @remarks A LATERAL subquery reads at most limit+1 items per followed feed in index order, so page 50 costs the same as
 * page 1. Queries start from the reader's subscriptions, so only an empty page needs an ownership check.
 * @param db - Database to read.
 * @param userId - The signed-in reader.
 * @param query - The scope, unread filter, order, page size and cursor.
 * @param now - The time to judge each feed's health at.
 * @returns The page, the next page's cursor (null on the last page) and `asOf`, Postgres's time before the page.
 * @throws {NotFoundError} `feed_not_found` / `category_not_found` (404) when the page is empty because the scope isn't
 * the reader's.
 */
export async function listItems(db: Database, userId: string, query: ItemListQuery, now = new Date()): Promise<ItemListResponse> {
    // The clock before the page: an item that arrives in between then stays unread after "mark all", never the reverse.
    const asOf = await databaseNow(db);
    const rows = await selectPage(db, userId, query);

    if (rows.length === 0)
        await assertScopeBelongsToReader(db, userId, query.scope);

    // selectPage reads one row more than a page: if it came back, there is a next page, starting after the page's last item.
    const lastShown = rows.length > query.limit ? rows[query.limit - 1] : undefined;
    const nextCursor = lastShown ? encodeCursor({ order: query.order, sortAt: lastShown.cursorSortAt, id: lastShown.id }) : null;

    // Only a feed's first page carries it; after the ownership check above, so a feed the reader doesn't follow still answers 404.
    const hasPictures = query.scope.kind === 'feed' && !query.cursor ? await feedHasPictures(db, query.scope.feedId) : null;

    return { items: rows.slice(0, query.limit).map((row) => toItemSummary(row, now)), nextCursor, asOf: asOf.toISOString(), hasPictures };
}

/**
 * Whether at least half of a feed's newest 20 items have an image we can proxy; false with none.
 *
 * @remarks Not user-scoped on purpose: `listItems` has already answered 404 for a feed the reader doesn't follow.
 * @param db - Database to read.
 * @param feedId - The feed.
 * @returns Whether it has pictures.
 */
export async function feedHasPictures(db: Database, feedId: string): Promise<boolean> {
    const newest = await db
        .select({ imageUrl: items.imageUrl })
        .from(items)
        .where(eq(items.feedId, feedId))
        .orderBy(sql`${items.sortAt} desc nulls first`, sql`${items.id} desc nulls first`)
        .limit(20);
    // A picture counts only if the thumbnail would draw: proxiedLink's own rule (http or https, 2048 characters at most).
    const shown = newest.filter((row) => proxiedLink('thumbnail', row.imageUrl) !== null).length;

    return newest.length > 0 && shown * 2 >= newest.length;
}

/**
 * One of the reader's items with its full content, and the items next to it in a list. Reading it doesn't mark it
 * read.
 *
 * @remarks The neighbours are two one-row `selectPage` calls from the item's own place in the list, so ties and
 * order match the list exactly. An item that isn't in `scope` (its feed moved category, say) gets no neighbours. An
 * item whose feed sends only the opening shows that opening, with `hasFullContent` false.
 * @param db - Database to read.
 * @param userId - The signed-in reader.
 * @param ref - The item's id or short id.
 * @param scope - The list the reader came from.
 * @param now - The time to judge its feed's health at.
 * @returns The item, and the next newer and older item in the scope (null at an end, or when it isn't in the scope).
 * @throws {NotFoundError} `item_not_found` (404) unless the reader follows the item's feed; checked first.
 * `feed_not_found` / `category_not_found` (404) when `scope` isn't the reader's.
 */
export async function getItem(db: Database, userId: string, ref: ItemRef, scope: ItemScope, now = new Date()): Promise<ItemResponse> {
    const [row] = await db
        .select({
            ...FEED_COLUMNS,
            ...SUMMARY_COLUMNS,
            isRead: IS_READ,
            contentHtml: items.contentHtml,
            repeatedBlocks: feeds.repeatedBlocks,
            imageAlts: items.imageAlts,
            updatedAt: items.updatedAt,
            cursorSortAt: microsecondUtcText(items.sortAt),
        })
        .from(items)
        .innerJoin(subscriptions, and(eq(subscriptions.feedId, items.feedId), eq(subscriptions.userId, userId)))
        .innerJoin(feeds, eq(feeds.id, items.feedId))
        .leftJoin(itemReadStates, readStateJoin(userId))
        .where(itemMatch(ref));

    if (!row)
        throw new NotFoundError('item_not_found', 'Item not found');

    const inScope = scope.kind === 'all' || (scope.kind === 'feed' ? row.feedId === scope.feedId : row.categoryId === scope.categoryId);

    // An item in the scope proves the scope is the reader's; otherwise it must at least be one of their own lists.
    if (!inScope)
        await assertScopeBelongsToReader(db, userId, scope);

    const neighbour = async (order: ItemListQuery['order']) => {
        const cursor = { order, sortAt: row.cursorSortAt, id: row.id };
        const [next] = await selectPage(db, userId, { scope, unreadOnly: false, order, limit: 1, cursor });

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
 * The page's rows: limit+1 items, newest or oldest first, after the cursor.
 *
 * @remarks The unread items are two sets that never overlap: ones the reader never marked, first seen since the feed's
 * cutoff, and ones they marked unread. Asked for together (`not IS_READ`), Postgres can use no index, and reads every
 * article of every feed when the reader is nearly caught up.
 * @param db - Database to read.
 * @param userId - The signed-in reader.
 * @param query - The list query.
 * @returns The rows, each with its feed and its sort time as microsecond text for the cursor.
 */
async function selectPage(db: Database, userId: string, query: ItemListQuery) {
    if (!query.unreadOnly)
        return selectPerFeed(db, userId, query);

    const [unmarked, markedUnread] = await Promise.all([selectPerFeed(db, userId, query), selectMarkedUnread(db, userId, query)]);
    const direction = query.order === 'newest' ? -1 : 1;
    // Fixed-width text both, so letters compare as Postgres compares the times and the ids.
    const place = (row: (typeof unmarked)[number]) => `${row.cursorSortAt} ${row.id}`;
    // By id: a mark made between the two queries can put an item in both.
    const rows = new Map([...unmarked, ...markedUnread].map((row) => [row.id, row]));

    return [...rows.values()].sort((a, b) => (place(a) < place(b) ? -direction : direction)).slice(0, query.limit + 1);
}

/**
 * The first limit+1 items after the cursor, from each followed feed's own first limit+1: all of them, or for the unread
 * list the ones the reader never marked.
 *
 * @param db - Database to read.
 * @param userId - The signed-in reader.
 * @param query - The list query.
 * @returns The rows, in the query's order.
 */
function selectPerFeed(db: Database, userId: string, query: ItemListQuery) {
    const { direction } = KEYSET[query.order];
    const pageSize = query.limit + 1;
    // Written without `or`, or the cutoff couldn't be checked in the index.
    const isUnmarkedUnread = and(sql`${items.firstSeenAt} >= coalesce(${subscriptions.readCutoff}, '-infinity')`, isNull(itemReadStates.itemId));

    const feedItems = db
        .select({ ...SUMMARY_COLUMNS, isRead: IS_READ.as('is_read') })
        .from(items)
        .leftJoin(itemReadStates, readStateJoin(userId))
        .where(and(eq(items.feedId, subscriptions.feedId), afterCursor(query), arrivedSince(query), query.unreadOnly ? isUnmarkedUnread : undefined))
        .orderBy(direction(items.sortAt), direction(items.id))
        .limit(pageSize)
        .as('feed_items');

    return db
        .select({
            ...FEED_COLUMNS,
            ...pageColumns(feedItems),
        })
        .from(subscriptions)
        .innerJoin(feeds, eq(feeds.id, subscriptions.feedId))
        .crossJoinLateral(feedItems)
        .where(and(eq(subscriptions.userId, userId), scopeCondition(query.scope)))
        .orderBy(direction(feedItems.sortAt), direction(feedItems.id))
        .limit(pageSize);
}

/**
 * The first limit+1 items after the cursor that the reader marked unread, from the feeds they follow.
 *
 * @param db - Database to read.
 * @param userId - The signed-in reader.
 * @param query - The list query.
 * @returns The rows, in the query's order.
 */
function selectMarkedUnread(db: Database, userId: string, query: ItemListQuery) {
    const { direction } = KEYSET[query.order];

    return db
        .select({ ...FEED_COLUMNS, ...SUMMARY_COLUMNS, isRead: IS_READ, cursorSortAt: microsecondUtcText(items.sortAt) })
        .from(itemReadStates)
        .innerJoin(items, eq(items.id, itemReadStates.itemId))
        .innerJoin(subscriptions, and(eq(subscriptions.feedId, items.feedId), eq(subscriptions.userId, itemReadStates.userId)))
        .innerJoin(feeds, eq(feeds.id, subscriptions.feedId))
        .where(and(eq(itemReadStates.userId, userId), eq(itemReadStates.isRead, false), afterCursor(query), arrivedSince(query), scopeCondition(query.scope)))
        .orderBy(direction(items.sortAt), direction(items.id))
        .limit(query.limit + 1);
}

/**
 * The condition for the items after the query's cursor.
 *
 * @param query - The list query.
 * @returns The condition, or undefined on the first page.
 */
function afterCursor({ order, cursor }: ItemListQuery): SQL | undefined {
    // Compares (sort time, id) as a pair, so items with the same time are split by id. The time stays text: a JS Date would round it.
    return cursor ? sql`(${items.sortAt}, ${items.id}) ${KEYSET[order].after} (${cursor.sortAt}::timestamptz, ${cursor.id}::uuid)` : undefined;
}

/**
 * The condition for the items that arrived after the query's `since`, however old their own date.
 *
 * @param query - The list query.
 * @returns The condition, or undefined when it has no `since`.
 */
function arrivedSince({ since }: ItemListQuery): SQL | undefined {
    return since && gt(items.firstSeenAt, since);
}

/**
 * A list or item row as the API sends it.
 *
 * @param row - The selected row.
 * @param now - The time to judge the feed's health at.
 * @returns The item under the reader's title for its feed, with the feed's icon and health, and ISO dates.
 */
export function toItemSummary(row: SummaryRow, now: Date): ItemSummary {
    return {
        id: row.id,
        shortId: row.shortId,
        feed: {
            id: row.feedId,
            title: row.customTitle ?? row.feedTitle,
            slug: row.feedSlug,
            iconUrl: iconLink(row.feedId, row.iconHash),
            categoryId: row.categoryId,
            health: deriveRowHealth(row, now),
            language: languageTag(row.feedLanguage),
        },
        title: row.title,
        url: row.url,
        author: row.author,
        summary: row.summary,
        imageUrl: proxiedLink('thumbnail', row.imageUrl),
        publishedAt: row.publishedAt?.toISOString() ?? null,
        sortAt: row.sortAt.toISOString(),
        firstSeenAt: row.firstSeenAt.toISOString(),
        hasFullContent: row.hasFullContent,
        isLinkOnly: row.isLinkOnly,
        discussionUrl: row.discussionUrl,
        isRead: row.isRead,
    };
}

/**
 * An item row with its content as the reader opens it.
 *
 * @param row - The selected row, with its content, its feed's repeated blocks and its image alts.
 * @param imageSizes - The sizes we know of its pictures ({@link readImageSizes}).
 * @param now - The time to judge the feed's health at.
 * @returns The summary, plus the cleaned-up content, the update time and the reading time.
 */
export function toItemDetail(
    row: SummaryRow & { contentHtml: string; repeatedBlocks: string[]; imageAlts: Record<string, string> | null; updatedAt: Date | null },
    imageSizes: ReadonlyMap<string, FrameSize>,
    now: Date,
): ItemDetail {
    // The feed's content gets its feed's cleanup (repeated blocks), and nothing else: never text from the web page.
    const { html, readingMinutes } = prepareArticleHtml(row.contentHtml, {
        articleUrl: row.url,
        repeatedBlocks: new Set(row.repeatedBlocks),
        author: row.author,
        imageAlts: row.imageAlts,
        imageSizes,
    });

    return {
        ...toItemSummary(row, now),
        // From the body sent, not the stored flag: right for items stored before the flag, and after its rule changes.
        isLinkOnly: hasNothingToRead(html),
        contentHtml: html,
        updatedAt: row.updatedAt?.toISOString() ?? null,
        readingMinutes,
    };
}

/**
 * A list row as a neighbour: just what a row and a loading byline need.
 *
 * @param row - The selected row.
 * @returns Its id, title, sort time and read state, and its feed under the reader's title with its icon.
 */
export function toItemNeighbour(row: PageRow): ItemNeighbour {
    return {
        id: row.id,
        shortId: row.shortId,
        title: row.title,
        sortAt: row.sortAt.toISOString(),
        isRead: row.isRead,
        feed: { id: row.feedId, title: row.customTitle ?? row.feedTitle, slug: row.feedSlug, iconUrl: iconLink(row.feedId, row.iconHash) },
    };
}

/**
 * A feed's language as an HTML `lang` value. Feeds also send `en_US`, or free text ("English").
 *
 * @param language - The language as the feed wrote it.
 * @returns The language tag, or null when it doesn't look like one.
 */
function languageTag(language: string | null): string | null {
    const tag = language?.trim().replaceAll('_', '-') ?? '';

    return /^[a-z]{2,3}(?:-[a-z0-9]{1,8})*$/i.test(tag) ? tag : null;
}
