// Everything the server does between requests, in one loop; what each job does is in its own module.

import type { Database } from './db';
import { env } from './config/env';
import { logger } from './config/logger';
import { describeError } from './lib/error-code';
import { fillDueBlurbs } from './modules/feeds/feeds.blurbs';
import { deleteUnusedFeeds } from './modules/feeds/feeds.cleanup';
import { refreshDueFeeds, type RefreshSummary } from './modules/feeds/feeds.refresh';
import { refreshDueIcons } from './modules/images/images.icons';

export interface BackgroundJobs {
    /** Stops claiming feeds; resolves once the burst in progress has finished. */
    stop: () => Promise<void>;
}

const MINUTE_MS = 60 * 1000;

/**
 * Starts the background work: a burst now, then the next one `tickMs` after each burst ends, so two bursts never
 * overlap. Each burst refreshes every followed or starter feed due before the next one, then looks for the icons not
 * checked in 7 days, then reads the pages of articles that came without a summary, and last deletes the feeds nobody has
 * had for 30 days.
 *
 * @remarks Between bursts nothing touches the database, so Neon can scale to zero.
 * @param db - Database to refresh.
 * @param options - `tickMs`, the time between bursts (FEED_REFRESH_TICK_MINUTES by default).
 * @returns A handle whose `stop` ends the loop gracefully.
 */
export function startBackgroundJobs(db: Database, { tickMs = env.FEED_REFRESH_TICK_MINUTES * MINUTE_MS } = {}): BackgroundJobs {
    let stopping = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let burst = runBurst();

    /** Runs one burst, then schedules the next unless it is stopping. */
    async function runBurst() {
        const startedAt = Date.now();
        const summary = await refreshDueFeeds(db, { dueWithinMs: tickMs, isStopping: () => stopping });

        logSummary(summary, Date.now() - startedAt);

        // Icons get half a tick at most, and a failure never stops the next burst.
        try {
            await refreshDueIcons(db, { deadline: Date.now() + tickMs / 2, isStopping: () => stopping });
        } catch (err) {
            logger.error({ error: describeError(err) }, 'Icon refresh failed');
        }

        // Summaries from article pages get a quarter tick, and a failure never stops the next burst either.
        try {
            await fillDueBlurbs(db, { deadline: Date.now() + tickMs / 4, isStopping: () => stopping });
        } catch (err) {
            logger.error({ error: describeError(err) }, 'Page summary pass failed');
        }

        // After the refresh, which gives every feed somebody has its 30 days again, also when the server was off for longer.
        try {
            await deleteUnusedFeeds(db, () => stopping);
        } catch (err) {
            logger.error({ error: describeError(err) }, 'Deleting unused feeds failed');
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
 * Logs one line per burst that found work; quiet bursts log nothing.
 *
 * @param summary - The burst's counts.
 * @param durationMs - How long it took.
 */
function logSummary(summary: RefreshSummary, durationMs: number) {
    const total = Object.values(summary).reduce((sum, count) => sum + count, 0);

    if (total === 0)
        return;

    logger.info({ total, durationMs, ...summary }, 'Feed refresh burst');
}
