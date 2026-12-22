import { and, asc, eq, exists, inArray, isNull, lt, lte, or, sql } from 'drizzle-orm';
import type { Database } from '../../db';
import { env } from '../../config/env';
import { HttpError, TooManyRequestsError } from '../../errors';
import { describeError } from '../../lib/error-code';
import { refreshDueIcons } from '../images/images.icons';
import { fillDueBlurbs } from './feeds.blurbs';
import { subscriptions } from '../subscriptions/subscriptions.schema';
import { ingestFeed } from './feeds.ingest';
import { feeds, starterFeeds } from './feeds.schema';

export interface FeedScheduler {
    /** Stops claiming feeds; resolves once the burst in progress has finished. */
    stop: () => Promise<void>;
}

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
// A claimed feed stays out of reach this long past the burst's window: far longer than one ingest takes.
const CLAIM_MS = 2 * MINUTE_MS;

/**
 * Starts refreshing stored feeds in the background: a burst now, then the next one `tickMs` after each burst ends, so
 * two bursts never overlap. Each burst refreshes every followed or starter feed due before the next burst, 5 at a
 * time, then looks for the icons of followed feeds not checked in 7 days.
 *
 * @remarks Between bursts nothing touches the database, so Neon can scale to zero.
 * @param db - Database to refresh.
 * @param options - `tickMs`, the time between bursts (FEED_REFRESH_TICK_MINUTES by default).
 * @returns A handle whose `stop` ends the loop gracefully.
 */
export function startFeedScheduler(db: Database, { tickMs = env.FEED_REFRESH_TICK_MINUTES * MINUTE_MS } = {}): FeedScheduler {
    let stopping = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let burst = runBurst();

    /** Runs one burst, then schedules the next unless the scheduler is stopping. */
    async function runBurst() {
        const startedAt = Date.now();
        const summary = await refreshDueFeeds(db, { dueWithinMs: tickMs, isStopping: () => stopping });

        logSummary(summary, Date.now() - startedAt);

        // Icons get half a tick at most, and a failure never stops the next burst.
        try {
            await refreshDueIcons(db, { deadline: Date.now() + tickMs / 2, isStopping: () => stopping });
        } catch (err) {
            console.error('Icon refresh failed:', describeError(err));
        }

        // Summaries from article pages get a quarter tick, and a failure never stops the next burst either.
        try {
            await fillDueBlurbs(db, { deadline: Date.now() + tickMs / 4, isStopping: () => stopping });
        } catch (err) {
            console.error('Page summary pass failed:', describeError(err));
        }

        if (!stopping) {
            timer = setTimeout(() => {
                burst = runBurst();
            }, tickMs);
        }
    }

    return {
        stop: async () => {
            stopping = true;
            clearTimeout(timer);
            await burst;
        },
    };
}

/**
 * One burst: workers claim and ingest due feeds until none are left, each feed at most once.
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

    /** One worker: claims and refreshes due feeds until none are left or the scheduler is stopping. */
    async function work() {
        while (!isStopping()) {
            const feed = await claimDueFeed(db, burst);

            if (!feed)
                return;

            summary[await refreshFeed(db, feed, clock())]++;
        }
    }

    const workers = await Promise.allSettled(Array.from({ length: concurrency }, work));
    const claimFailure = workers.find((worker) => worker.status === 'rejected');

    if (claimFailure)
        console.error('Feed refresh: claiming due feeds failed:', describeError(claimFailure.reason));

    return summary;
}

/**
 * Claims the most overdue feed that someone follows (or that guests see), moving its next_fetch_at past this burst's
 * window, in one statement.
 *
 * @remarks SKIP LOCKED lets a second server claiming at the same time take a different feed.
 * @param db - Database to claim from.
 * @param burst - When the burst started and the end of its window.
 * @returns The feed's id and URL, or undefined when none is due.
 */
async function claimDueFeed(db: Database, { startedAt, dueBy }: BurstWindow): Promise<ClaimedFeed | undefined> {
    const isFollowed = exists(db.select({ one: sql`1` }).from(subscriptions).where(eq(subscriptions.feedId, feeds.id)));
    const isStarter = exists(db.select({ one: sql`1` }).from(starterFeeds).where(eq(starterFeeds.feedId, feeds.id)));
    // A feed fetched in this burst can be due again inside its window (15 min minus jitter); it waits for the next burst.
    const notFetchedThisBurst = or(isNull(feeds.lastFetchedAt), lt(feeds.lastFetchedAt, startedAt));
    const mostOverdue = db
        .select({ id: feeds.id })
        .from(feeds)
        .where(and(lte(feeds.nextFetchAt, dueBy), notFetchedThisBurst, or(isFollowed, isStarter)))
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
        const result = await ingestFeed(db, feed.url, { now });

        return result.notModified ? 'notModified' : 'fetched';
    } catch (err) {
        // Our own per-host limit, not the feed: its claim brings it back next burst.
        if (err instanceof TooManyRequestsError)
            return 'deferred';

        const host = new URL(feed.url).hostname;

        if (err instanceof HttpError) {
            console.warn(`Feed refresh: feed ${feed.id} (${host}) failed: ${err.code}`);

            return 'failed';
        }

        console.error(`Feed refresh: feed ${feed.id} (${host}) crashed:`, describeError(err));

        return 'crashed';
    }
}

/**
 * Logs one line per burst that found work; quiet bursts log nothing.
 *
 * @param summary - The burst's counts.
 * @param durationMs - How long it took.
 */
function logSummary(summary: RefreshSummary, durationMs: number) {
    const total = Object.values(summary).reduce((sum, count) => sum + count, 0);

    if (total === 0)
        return;

    const { fetched, notModified, failed, deferred, crashed } = summary;

    console.log(
        `Feed refresh: ${total} checked in ${(durationMs / 1000).toFixed(1)}s (${fetched} updated, ${notModified} unchanged, ` +
            `${failed} failed, ${deferred} deferred, ${crashed} crashed)`,
    );
}
