import { and, asc, inArray, isNull, lt, lte, or, sql } from 'drizzle-orm';
import type { Database } from '../../db';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { HttpError, TooManyRequestsError } from '../../errors';
import { describeError } from '../../lib/error-code';
import { ingestFeed } from './feeds.ingest';
import { isShown } from './feeds.queries';
import { feeds } from './feeds.schema';

export type RefreshSummary = Record<RefreshOutcome, number>;

type RefreshOutcome = 'fetched' | 'notModified' | 'failed' | 'deferred' | 'crashed';

interface RefreshOptions {
    /** Refresh every feed due before now + this: the time until the next burst. */
    dueWithinMs: number;
    clock?: () => Date;
    concurrency?: number;
    isStopping?: () => boolean;
}

interface ClaimedFeed {
    id: string;
    url: string;
}

interface BurstWindow {
    startedAt: Date;
    dueBy: Date;
}

const MINUTE_MS = 60 * 1000;
const CONCURRENCY = 5;
// A feed that held its worker this long (4 s; most take under one) counts as slow for a week. There can be any number of them,
// so together they get two of the workers, for the first quarter of the time until the next burst.
const SLOW_MS = 0.4 * env.FEED_FETCH_TIMEOUT_MS;
const SLOW_FOR_MS = 7 * 24 * 60 * MINUTE_MS;
const SLOW_WORKERS = 2;
const SLOW_SHARE = 0.25;
// Nobody waits for these, and some sites answer only after 10 seconds (The Washington Post takes 8 to 10).
const REFRESH_TIMEOUT_MS = 2 * env.FEED_FETCH_TIMEOUT_MS;
// A claimed feed stays out of reach this long past the burst's window: far longer than one ingest takes.
const CLAIM_MS = 2 * MINUTE_MS;

// The slow feeds' ids → until when they count as slow. Only in this process: after a restart a burst learns them again.
const slowFeeds = new Map<string, number>();

/**
 * One burst: workers claim and ingest due feeds until none are left, each feed at most once. Slow feeds past their share of
 * it stay due, first in line for the next one.
 *
 * @remarks Never throws: a feed's failure is counted (ingestFeed stores it on the feed), and a failed claim (database
 * down) ends the burst with a log line.
 * @param db - Database to refresh.
 * @param options - The burst's window, and for tests a clock, the number of workers and a stop check.
 * @returns How many feeds were fetched, not modified, failed, deferred (busy host) or crashed.
 */
export async function refreshDueFeeds(db: Database, options: RefreshOptions): Promise<RefreshSummary> {
    const { dueWithinMs, clock = () => new Date(), concurrency = CONCURRENCY, isStopping = () => false } = options;
    const startedAt = clock();
    const burst: BurstWindow = { startedAt, dueBy: new Date(startedAt.getTime() + dueWithinMs) };
    const summary: RefreshSummary = { fetched: 0, notModified: 0, failed: 0, deferred: 0, crashed: 0 };
    const slowEndsAt = performance.now() + SLOW_SHARE * dueWithinMs;

    for (const [id, until] of slowFeeds) {
        if (until <= startedAt.getTime())
            slowFeeds.delete(id);
    }

    /**
     * One worker: claims and refreshes due feeds until none are left for it or the scheduler is stopping.
     *
     * @param takesSlow - Whether it may take slow feeds too, while their share of the burst lasts.
     */
    async function work(takesSlow: boolean) {
        while (!isStopping()) {
            const feed = await claimDueFeed(db, burst, takesSlow && performance.now() < slowEndsAt ? [] : [...slowFeeds.keys()]);

            if (!feed)
                return;

            const now = clock();
            const claimedAt = performance.now();

            summary[await refreshFeed(db, feed, now)]++;

            if (performance.now() - claimedAt >= SLOW_MS)
                slowFeeds.set(feed.id, now.getTime() + SLOW_FOR_MS);
        }
    }

    const workers = await Promise.allSettled(Array.from({ length: concurrency }, (_, index) => work(index < SLOW_WORKERS)));
    const claimFailure = workers.find((worker) => worker.status === 'rejected');

    if (claimFailure)
        logger.error({ error: describeError(claimFailure.reason) }, 'Feed refresh: claiming due feeds failed');

    return summary;
}

/**
 * Claims the most overdue feed that someone follows (or that guests see), moving its next_fetch_at past this burst's
 * window, in one statement.
 *
 * @remarks SKIP LOCKED lets a second server claiming at the same time take a different feed.
 * @param db - Database to claim from.
 * @param burst - When the burst started and the end of its window.
 * @param exceptIds - Feeds to leave for another worker or the next burst.
 * @returns The feed's id and URL, or undefined when none is due.
 */
async function claimDueFeed(db: Database, { startedAt, dueBy }: BurstWindow, exceptIds: string[]): Promise<ClaimedFeed | undefined> {
    // A feed fetched in this burst can be due again inside its window (15 min minus jitter); it waits for the next burst.
    const notFetchedThisBurst = or(isNull(feeds.lastFetchedAt), lt(feeds.lastFetchedAt, startedAt));
    const mostOverdue = db
        .select({ id: feeds.id })
        .from(feeds)
        .where(and(lte(feeds.nextFetchAt, dueBy), notFetchedThisBurst, isShown(db), sql`${feeds.id} <> all(${sql.param(exceptIds)}::uuid[])`))
        .orderBy(asc(feeds.nextFetchAt))
        .limit(1)
        .for('update', { skipLocked: true });

    const [claimed] = await db
        .update(feeds)
        .set({ nextFetchAt: new Date(dueBy.getTime() + CLAIM_MS) })
        .where(inArray(feeds.id, mostOverdue))
        .returning({ id: feeds.id, url: feeds.url });

    return claimed;
}

/**
 * Ingests one claimed feed and sorts the result.
 *
 * @remarks A routine failure (it repeats daily for a dead feed) logs the host, never the full URL, which can carry a
 * private token. A crash is a bug, so it is logged with `describeError` (stack included, no SQL values), as
 * errorHandler does for unexpected errors.
 * @param db - Database to store into.
 * @param feed - The claimed feed.
 * @param now - The time of the fetch.
 * @returns 'fetched', 'notModified', 'failed', 'deferred' (our own per-host limit) or 'crashed'.
 */
async function refreshFeed(db: Database, feed: ClaimedFeed, now: Date): Promise<RefreshOutcome> {
    try {
        const result = await ingestFeed(db, feed.url, { now, timeoutMs: REFRESH_TIMEOUT_MS });

        return result.notModified ? 'notModified' : 'fetched';
    } catch (err) {
        // Our own per-host limit, not the feed: its claim brings it back next burst.
        if (err instanceof TooManyRequestsError)
            return 'deferred';

        const host = new URL(feed.url).hostname;

        if (err instanceof HttpError) {
            logger.warn({ feedId: feed.id, host, code: err.code }, 'Feed refresh: feed failed');

            return 'failed';
        }

        logger.error({ feedId: feed.id, host, error: describeError(err) }, 'Feed refresh: feed crashed');

        return 'crashed';
    }
}
