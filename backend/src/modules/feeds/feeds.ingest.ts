import { createHash } from 'node:crypto';
import { and, eq, inArray, like, or, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import type { FeedCacheValidators, FeedErrorCode } from '@frontpage/shared';
import type { Database, Transaction } from '../../db';
import { parseFeedUrl, SHARED_LINK_ID_PREFIX, type ReadFeed, type ReadItem } from '../../lib/feed';
import { HttpError, ServiceUnavailableError, TooManyRequestsError, UnprocessableEntityError } from '../../errors';
import { describeError, isRefusedValue, retryOnClash } from '../../lib/error-code';
import { logger } from '../../config/logger';
import { items } from '../items/items.schema';
import { settleFirstDownload } from '../subscriptions/subscriptions.queries';
import { nextFetchAt } from './feeds.backoff';
import { fetchUpstream, keepUnsentValidators, readFetchedFeed, unexpectedNotModifiedError, type FreshResult, type NotModifiedResult } from './feeds.fetch';
import { applyPermanentRedirect } from './feeds.merge';
import { feeds } from './feeds.schema';
import type { IngestOptions, IngestResult } from './feeds.types';

interface StoredFeed {
    id: string;
    etag: string | null;
    lastModified: string | null;
    consecutiveFailures: number;
    /** null: never downloaded yet. */
    lastSuccessAt: Date | null;
}

type FetchOutcome =
    | { kind: 'fresh'; result: FreshResult; feed: ReadFeed }
    | { kind: 'notModified'; result: NotModifiedResult; stored: StoredFeed };

type ItemRow = Omit<typeof items.$inferInsert, 'firstSeenAt'> & { firstSeenAt: SQL };

type IngestSettings = Required<Omit<IngestOptions, 'signal' | 'timeoutMs'>>;

interface ItemCounts {
    inserted: number;
    updated: number;
    unchanged: number;
}

const ERROR_MESSAGE_MAX = 500;

// The busiest real feed (DEV Community) sends 1,125 in a day; a broken one, whose ids change on every fetch, has no end.
const NEW_ITEMS_PER_DAY = 2_000;

// DEV Community's articles of one day are up to 14 MB of text; a hostile feed can send 5 MB on every fetch.
const NEW_TEXT_PER_DAY = 20 * 1024 * 1024;
const DAY_MS = 24 * 60 * 60 * 1000;

// A feed's id → the bytes of article text it has added, and when its day is over. Only in this process, as the other limits:
// a restart starts a new day for every feed.
const addedText = new Map<string, { bytes: number; until: number }>();

/**
 * Fetches one feed and stores it: one `feeds` row per URL, one `items` row per (feed, guid). The scheduler, subscribing
 * and a reader's retry all go through it.
 *
 * @remarks The fetch runs outside any transaction, so a slow feed never holds one open. Only new or edited items (by
 * content hash) are written, and items missing from the fetch are kept.
 * @param db - Database to store into.
 * @param url - The feed URL.
 * @param options - The time of the fetch, and whether it's a reader's retry (which leaves the schedule alone) or their try
 * at following it (which leaves the feed alone when it fails).
 * @returns The stored feed's id and URL, how many items were inserted, updated and unchanged, any permanent move or
 * merge, and the feed's warnings.
 * @throws {HttpError} The feed's error (e.g. `timeout`, `not_a_feed`), after recording it on the stored feed (not for a try);
 * `rate_limited` (429) when its host is busy, recording nothing. Any other error is rethrown with nothing written.
 */
export async function ingestFeed(db: Database, url: string, options: IngestOptions = {}): Promise<IngestResult> {
    const settings: IngestSettings = { now: options.now ?? new Date(), manual: options.manual ?? false, isTrial: options.isTrial ?? false };
    const { now } = settings;
    const feedUrl = parseFeedUrl(url).href;
    const [storedRow] = await db
        .select({
            id: feeds.id,
            etag: feeds.etag,
            lastModified: feeds.lastModified,
            consecutiveFailures: feeds.consecutiveFailures,
            lastSuccessAt: feeds.lastSuccessAt,
        })
        .from(feeds)
        .where(eq(feeds.url, feedUrl));
    const stored = storedRow ?? null;

    const outcome = await fetchForIngest(db, feedUrl, stored, settings, options);

    try {
        // Another fetch can store the address this feed moved to first; tried again, the move merges into that one.
        return await retryOnClash(() => storeOutcome(db, feedUrl, stored, outcome, now), 'feeds_url_unique');
    } catch (err) {
        if (!isRefusedValue(err))
            throw err;

        // It fails the same way on every fetch, so the feed's readers are told, and it is fetched less often.
        const refusal = new UnprocessableEntityError('parse_error', 'The feed holds text that could not be stored');

        logger.error(`Storing a feed failed: ${describeError(err)}`);

        if (stored)
            await recordFailure(db, stored, refusal, settings);

        throw refusal;
    }
}

/**
 * Stores what a fetch brought, all of it or nothing: the feed's row (moved or merged after a permanent redirect) and its
 * items.
 *
 * @param db - Database to store into.
 * @param feedUrl - The URL it was fetched from.
 * @param stored - The stored feed, or null when it's new.
 * @param outcome - What the fetch brought.
 * @param now - The time of the fetch.
 * @returns What changed.
 */
async function storeOutcome(db: Database, feedUrl: string, stored: StoredFeed | null, outcome: FetchOutcome, now: Date): Promise<IngestResult> {
    return db.transaction(async (tx) => {
        const target = await applyPermanentRedirect(tx, stored?.id ?? null, feedUrl, outcome.result.redirect);

        if (outcome.kind === 'notModified') {
            const feedId = await recordNotModified(tx, target.url, outcome.result.validators, outcome.stored, now);

            return { feedId, ...target, notModified: true, inserted: 0, updated: 0, unchanged: 0, warnings: [] };
        }

        // After a merge the kept feed counts: others may follow that one already, and its articles aren't new to them.
        const [kept] = target.mergedFeedId
            ? await tx.select({ lastSuccessAt: feeds.lastSuccessAt }).from(feeds).where(eq(feeds.url, target.url))
            : [stored];
        const isFirstDownload = kept?.lastSuccessAt === null;
        const feedId = await upsertFeed(tx, target.url, outcome.feed, outcome.result.validators, now);
        const counts = await writeItems(tx, feedId, await settleSharedLinks(tx, feedId, outcome.feed.items));

        // A daily limit left some out. With the validators the next fetch would get a 304, and never see them again.
        if (counts.inserted + counts.updated + counts.unchanged < outcome.feed.items.length)
            await tx.update(feeds).set({ etag: null, lastModified: null }).where(eq(feeds.id, feedId));

        if (isFirstDownload && counts.inserted > 0)
            await settleFirstDownload(tx, feedId);

        return { feedId, ...target, notModified: false, ...counts, warnings: outcome.feed.warnings };
    });
}

/**
 * Downloads the feed with the stored validators.
 *
 * @param db - Database to record a failure in.
 * @param feedUrl - The feed URL.
 * @param stored - The stored feed, or null when it's new.
 * @param settings - The time of the fetch, and whether it's a reader's retry or try.
 * @param limits - The signal that stops the download, and a shorter timeout.
 * @returns The fresh feed, or the 304 with the stored row it stands for.
 * @throws {HttpError} The feed's error, after recording it on the stored feed (except a busy host); a 304 for a new
 * feed, which has no stored copy to stand for.
 */
async function fetchForIngest(db: Database, feedUrl: string, stored: StoredFeed | null, settings: IngestSettings, limits: Pick<IngestOptions, 'signal' | 'timeoutMs'>): Promise<FetchOutcome> {
    try {
        const sentValidators = { etag: stored?.etag ?? null, lastModified: stored?.lastModified ?? null };
        const result = await fetchUpstream(new URL(feedUrl), sentValidators, limits.signal, limits.timeoutMs);

        if (!result.notModified)
            return { kind: 'fresh', result, feed: await readFetchedFeed(result, feedUrl) };

        if (!stored)
            throw unexpectedNotModifiedError('to a request without validators');

        return { kind: 'notModified', result, stored };
    } catch (err) {
        // A busy host is our own limit, not the feed failing, so it leaves the stored feed untouched.
        if (stored && err instanceof HttpError && !(err instanceof TooManyRequestsError))
            await recordFailure(db, stored, err, settings);

        throw err;
    }
}

/**
 * Records a failed fetch on a stored feed, in one atomic update so concurrent failures can't lose a count.
 *
 * @remarks The backoff uses the count read before the fetch: a rare concurrent failure only makes one wait a step
 * shorter. A reader's retry skips both the count and the backoff, so one reader's clicks can't push back the refresh
 * for everyone following the feed. A try at following it records nothing: it can fail where the background, which allows
 * more time, succeeds, and the followers would see an error that isn't there.
 * @param db - Database to update.
 * @param stored - The stored feed.
 * @param err - The feed's error.
 * @param settings - The time of the fetch, and whether it's a reader's retry or try.
 */
async function recordFailure(db: Database, stored: StoredFeed, err: HttpError, { now, manual, isTrial }: IngestSettings) {
    if (isTrial)
        return;

    const backoff = {
        consecutiveFailures: sql`${feeds.consecutiveFailures} + 1`,
        nextFetchAt: nextFetchAt(now, { failures: stored.consecutiveFailures + 1, retryable: err.retryable }),
    };

    await db
        .update(feeds)
        .set({
            lastFetchedAt: now,
            // Every error fetchFeed, decodeFeed and normalizeFeed throw carries a feed error code.
            lastErrorCode: err.code as FeedErrorCode,
            lastErrorMessage: err.message.slice(0, ERROR_MESSAGE_MAX),
            lastErrorStatus: err.upstreamStatus ?? null,
            lastErrorRetryable: err.retryable,
            ...(!manual && backoff),
        })
        .where(eq(feeds.id, stored.id));
}

/**
 * Records a 304 on the stored feed as a success, keeping validators the 304 didn't resend.
 *
 * @param tx - Transaction to run in.
 * @param url - The URL the feed is stored under (after any permanent move).
 * @param validators - What the 304 sent.
 * @param stored - The feed as read before the fetch.
 * @param now - The time of the fetch.
 * @returns The feed's id.
 * @throws {ServiceUnavailableError} `busy` (503) when a concurrent ingest renamed or merged the row away during the fetch.
 */
async function recordNotModified(tx: Transaction, url: string, validators: FeedCacheValidators, stored: StoredFeed, now: Date): Promise<string> {
    const [row] = await tx
        .update(feeds)
        .set({ ...successColumns(now), ...keepUnsentValidators(validators, stored) })
        .where(eq(feeds.url, url))
        .returning({ id: feeds.id });

    // A concurrent ingest can rename or merge the row away between the fetch and this transaction.
    if (!row)
        throw new ServiceUnavailableError('busy', 'The feed changed while it was being fetched');

    return row.id;
}

/**
 * The bookkeeping a successful fetch writes: times, the next fetch, and a cleared error.
 *
 * @param now - The time of the fetch.
 * @returns The columns to set.
 */
function successColumns(now: Date) {
    return {
        lastFetchedAt: now,
        lastSuccessAt: now,
        nextFetchAt: nextFetchAt(now),
        consecutiveFailures: 0,
        lastErrorCode: null,
        lastErrorMessage: null,
        lastErrorStatus: null,
        lastErrorRetryable: false,
    };
}

/**
 * Inserts the feed at `url`, or refreshes its metadata, validators and bookkeeping when it exists (race-safe).
 *
 * @param tx - Transaction to run in.
 * @param url - The URL to store it under.
 * @param feed - The fetched feed.
 * @param validators - The response's ETag / Last-Modified.
 * @param now - The time of the fetch.
 * @returns The feed's id.
 * @throws {Error} When the upsert returns no row (never expected).
 */
async function upsertFeed(tx: Transaction, url: string, feed: ReadFeed, validators: FeedCacheValidators, now: Date): Promise<string> {
    const columns = {
        title: feed.title,
        description: feed.description,
        siteUrl: feed.siteUrl,
        imageUrl: feed.imageUrl,
        format: feed.format,
        language: feed.language,
        // From this fetch's articles: a block most of them share is the feed's, not any article's.
        repeatedBlocks: feed.repeatedBlocks,
        etag: validators.etag,
        lastModified: validators.lastModified,
        ...successColumns(now),
    };

    const [row] = await tx
        .insert(feeds)
        .values({ url, ...columns })
        .onConflictDoUpdate({ target: feeds.url, set: { ...columns, updatedAt: now } })
        .returning({ id: feeds.id });

    if (!row)
        throw new Error(`Storing a feed of ${new URL(url).hostname} returned no row`);

    return row.id;
}

/**
 * Gives an item without an id of its own the one it is stored under. That is its link, unless the feed's items share it (a
 * status page's alerts, all linking to the page): then each needs an id of its own, or the next alert would be written over
 * the last. The same goes for a link that is another item's own id.
 *
 * @remarks A feed is taken for such a list once two of its items had one link at the same time. One item alone may just as
 * well be a single article that keeps changing ("Current conditions"), which stays one article. The one stored under the
 * link before that keeps it.
 * @param tx - Transaction to run in.
 * @param feedId - The feed's id.
 * @param fetched - The fetched items.
 * @returns The items, with the ids to store them under.
 */
async function settleSharedLinks(tx: Transaction, feedId: string, fetched: ReadItem[]): Promise<ReadItem[]> {
    const links = fetched.flatMap((item) => (item.sharedLinkId && item.url ? [item.url] : []));

    if (links.length === 0)
        return fetched;

    const linkIds = fetched.flatMap((item) => (item.sharedLinkId ? [item.id] : []));
    const stored = await tx
        .select({ guid: items.guid, url: items.url, title: items.title, publishedAt: items.publishedAt })
        .from(items)
        .where(and(eq(items.feedId, feedId), or(inArray(items.guid, linkIds), and(like(items.guid, `${SHARED_LINK_ID_PREFIX}%`), inArray(items.url, links)))));
    const underLink = new Map(stored.map((row) => [row.guid, row]));
    const sharedLinks = new Set([
        ...links.filter((link, index) => links.indexOf(link) !== index),
        ...stored.flatMap((row) => (row.guid.startsWith(SHARED_LINK_ID_PREFIX) && row.url ? [row.url] : [])),
    ]);

    const ownIds = new Set(fetched.flatMap((item) => (item.sharedLinkId ? [] : [item.id])));

    return fetched.map((item) => {
        const first = underLink.get(item.id);
        const isFirst = first?.title === item.title && (first.publishedAt?.toISOString() ?? null) === item.publishedAt;

        const isTaken = ownIds.has(item.id) || (item.url !== null && sharedLinks.has(item.url) && !isFirst);

        return item.sharedLinkId && isTaken ? { ...item, id: item.sharedLinkId } : item;
    });
}

/**
 * Upserts the fetched items in one statement, skipping those whose stored hash already matches, then refreshes the
 * feed's latest item time. Past NEW_ITEMS_PER_DAY new ones in a day, only edits are stored, and past NEW_TEXT_PER_DAY only
 * what adds no more than is left. What didn't fit is new again on the next fetch.
 *
 * @remarks New items get their `first_seen_at` from Postgres's clock as they are written ({@link toItemRow}). The
 * fetch's own time can be up to 15 s earlier, and "mark all as read" would then cover items stored after the reader's
 * page loaded.
 * @param tx - Transaction to run in.
 * @param feedId - The feed's id.
 * @param fetched - The fetched items.
 * @returns How many were inserted, updated and unchanged; ones past a daily limit are in none of these.
 */
async function writeItems(tx: Transaction, feedId: string, fetched: ReadItem[]): Promise<ItemCounts> {
    if (fetched.length === 0)
        return { inserted: 0, updated: 0, unchanged: 0 };

    const fetchedGuids = fetched.map((item) => item.id);
    const stored = await tx
        .select({ guid: items.guid, contentHash: items.contentHash, textBytes: sql<number>`octet_length(${items.contentHtml})` })
        .from(items)
        .where(and(eq(items.feedId, feedId), inArray(items.guid, fetchedGuids)));
    const storedItems = new Map(stored.map((row) => [row.guid, row]));
    const today = textOfToday(feedId);
    // Counted only when there is something new, as most fetches bring nothing.
    const hasNew = storedItems.size < fetched.length;
    const roomForNew = hasNew ? NEW_ITEMS_PER_DAY - (await countNewToday(tx, feedId)) : 0;

    const rows: ItemRow[] = [];
    const counts: ItemCounts = { inserted: 0, updated: 0, unchanged: 0 };
    let addedBytes = 0;

    for (const [position, item] of fetched.entries()) {
        const contentHash = hashItem(item);
        const before = storedItems.get(item.id);

        if (before?.contentHash === contentHash) {
            counts.unchanged++;

            continue;
        }

        // An edit adds only what it makes longer, or gives back what it makes shorter: a feed that rewrites the same articles
        // all day doesn't fill the database.
        const growth = Buffer.byteLength(item.contentHtml) - (before?.textBytes ?? 0);
        const fits = growth <= 0 || today.bytes + addedBytes + growth <= NEW_TEXT_PER_DAY;

        if (!fits || (!before && counts.inserted >= roomForNew))
            continue;

        addedBytes += growth;
        counts[before ? 'updated' : 'inserted']++;
        rows.push(toItemRow(feedId, item, position, contentHash));
    }

    if (rows.length === 0)
        return counts;

    // A short-id clash undoes only this savepoint, and the insert runs again: building it draws fresh ids (the column's
    // default). first_seen_at and short_id are left out of the update, so an edited article keeps both.
    await retryOnClash(() => tx.transaction((savepoint) => upsertItems(savepoint, rows)), 'items_short_id_unique');
    addedText.set(feedId, { bytes: Math.max(0, textOfToday(feedId).bytes + addedBytes), until: today.until });

    await tx
        .update(feeds)
        .set({ latestItemAt: sql`(select max(${items.sortAt}) from ${items} where ${items.feedId} = ${feedId})` })
        .where(eq(feeds.id, feedId));

    return counts;
}

/**
 * How much article text the feed has added in its current day, which starts with the first it adds.
 *
 * @param feedId - The feed's id.
 * @returns The bytes, and when the day is over (Unix ms).
 */
function textOfToday(feedId: string): { bytes: number; until: number } {
    const added = addedText.get(feedId);

    return added && added.until > Date.now() ? added : { bytes: 0, until: Date.now() + DAY_MS };
}

/**
 * How many of the feed's articles were first seen in the last 24 hours.
 *
 * @param tx - Transaction to run in.
 * @param feedId - The feed's id.
 * @returns The count.
 */
async function countNewToday(tx: Transaction, feedId: string): Promise<number> {
    return tx.$count(items, and(eq(items.feedId, feedId), sql`${items.firstSeenAt} > now() - interval '1 day'`));
}

/**
 * Inserts new items and updates edited ones, matched on (feed, guid).
 *
 * @param tx - Transaction (here, a savepoint) to run in.
 * @param rows - The new and edited items.
 */
async function upsertItems(tx: Transaction, rows: ItemRow[]): Promise<void> {
    await tx
        .insert(items)
        .values(rows)
        .onConflictDoUpdate({
            target: [items.feedId, items.guid],
            set: {
                url: excluded(items.url),
                title: excluded(items.title),
                author: excluded(items.author),
                // A summary read from the article's page (feeds.blurbs.ts) stays until the feed sends its own. The same
                // keeps a feed's earlier summary if it later sends none: the two can't be told apart, and either beats none.
                // A new link is a new page: its old page summary goes, and the page is read again.
                summary: sql`case when ${excluded(items.summary)} = '' and ${excluded(items.url)} is not distinct from ${items.url} then ${items.summary} else ${excluded(items.summary)} end`,
                pageCheckedAt: sql`case when ${excluded(items.url)} is not distinct from ${items.url} then ${items.pageCheckedAt} end`,
                // The page's alt text follows the same rule: kept for the same link, gone with a new one.
                imageAlts: sql`case when ${excluded(items.url)} is not distinct from ${items.url} then ${items.imageAlts} end`,
                contentHtml: excluded(items.contentHtml),
                hasFullContent: excluded(items.hasFullContent),
                isLinkOnly: excluded(items.isLinkOnly),
                discussionUrl: excluded(items.discussionUrl),
                hasUndescribedImages: excluded(items.hasUndescribedImages),
                imageUrl: excluded(items.imageUrl),
                publishedAt: excluded(items.publishedAt),
                updatedAt: excluded(items.updatedAt),
                contentHash: excluded(items.contentHash),
            },
            setWhere: sql`${items.contentHash} is distinct from ${excluded(items.contentHash)}`,
        });
}

/**
 * A hash of every stored field of an item: equal hashes mean the stored row is already up to date.
 *
 * @param item - The fetched item.
 * @returns Its SHA-256, in hex.
 */
function hashItem(item: ReadItem): string {
    const fields = [
        item.title,
        item.url,
        item.author,
        item.summary,
        item.contentHtml,
        item.hasFullContent,
        item.isLinkOnly,
        item.discussionUrl,
        item.imageUrl,
        item.publishedAt,
        item.updatedAt,
    ];

    return createHash('sha256').update(JSON.stringify(fields)).digest('hex');
}

/**
 * A fetched item as an `items` row.
 *
 * @param feedId - The feed's id.
 * @param item - The fetched item.
 * @param position - Its place in the fetch, 0 for the newest.
 * @param contentHash - Its hash ({@link hashItem}).
 * @returns The row to insert.
 */
function toItemRow(feedId: string, item: ReadItem, position: number, contentHash: string): ItemRow {
    return {
        feedId,
        guid: item.id,
        url: item.url,
        title: item.title,
        author: item.author,
        summary: item.summary,
        contentHtml: item.contentHtml,
        hasFullContent: item.hasFullContent,
        isLinkOnly: item.isLinkOnly,
        discussionUrl: item.discussionUrl,
        hasUndescribedImages: item.hasUndescribedImages,
        imageUrl: item.imageUrl,
        publishedAt: item.publishedAt ? new Date(item.publishedAt) : null,
        updatedAt: item.updatedAt ? new Date(item.updatedAt) : null,
        contentHash,
        // The insert's own start, not the transaction's (now()): a list loaded between this and the commit misses the item,
        // and its "mark all as read" covers it. A microsecond apart, so items without a date, which sort by this, keep the
        // feed's order.
        firstSeenAt: sql`statement_timestamp() - ${position} * interval '1 microsecond'`,
    };
}

/**
 * The value an upsert tried to insert for a column (`excluded.<column>`), typed so a column rename can't silently
 * break the SQL.
 *
 * @param column - The column.
 * @returns SQL naming `excluded.<column>`.
 */
function excluded(column: AnyPgColumn) {
    return sql`excluded.${sql.identifier(column.name)}`;
}
