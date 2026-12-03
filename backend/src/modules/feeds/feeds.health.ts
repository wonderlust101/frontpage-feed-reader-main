import type { FeedHealth } from '@frontpage/shared';
import { feeds } from './feeds.schema';

type FeedHealthInput = Pick<typeof feeds.$inferSelect, 'lastErrorCode' | 'lastSuccessAt' | 'consecutiveFailures' | 'latestItemAt' | 'createdAt'>;

/** A joined row carries the feed's createdAt as feedCreatedAt, beside the subscription's own createdAt. */
interface FeedHealthRow extends Omit<FeedHealthInput, 'createdAt'> {
    feedCreatedAt: Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const DEAD_MIN_FAILURES = 5;
const DEAD_MIN_DAYS = 7;
const STALE_DAYS = 30;

/** The columns {@link deriveRowHealth} reads, for a select that joins feeds. */
export const FEED_HEALTH_COLUMNS = {
    lastErrorCode: feeds.lastErrorCode,
    lastSuccessAt: feeds.lastSuccessAt,
    consecutiveFailures: feeds.consecutiveFailures,
    latestItemAt: feeds.latestItemAt,
    feedCreatedAt: feeds.createdAt,
};

/**
 * A feed's health, worked out from its fetch columns on every read (never stored). The first match wins: dead (keeps
 * failing and no success for a week) → error (last fetch failed) → stale (no new item for 30 days) → active.
 *
 * @remarks A feed that publishes rarely but fetches fine is stale, never dead: only failures make a feed dead. A feed
 * with no items counts from when it was first stored, and no success counts as infinitely long ago.
 * @param feed - The feed's fetch columns.
 * @param now - The time to judge it at.
 * @returns 'dead', 'error', 'stale' or 'active'.
 */
export function deriveHealth(feed: FeedHealthInput, now: Date): FeedHealth {
    if (feed.lastErrorCode) {
        const msSinceSuccess = feed.lastSuccessAt ? now.getTime() - feed.lastSuccessAt.getTime() : Infinity;
        const isDead = feed.consecutiveFailures >= DEAD_MIN_FAILURES && msSinceSuccess >= DEAD_MIN_DAYS * DAY_MS;

        return isDead ? 'dead' : 'error';
    }

    const lastNewItemAt = feed.latestItemAt ?? feed.createdAt;

    return now.getTime() - lastNewItemAt.getTime() >= STALE_DAYS * DAY_MS ? 'stale' : 'active';
}

/**
 * {@link deriveHealth} for a row selected with FEED_HEALTH_COLUMNS.
 *
 * @param row - The joined row.
 * @param now - The time to judge it at.
 * @returns The feed's health.
 */
export function deriveRowHealth(row: FeedHealthRow, now: Date): FeedHealth {
    return deriveHealth({ ...row, createdAt: row.feedCreatedAt }, now);
}
