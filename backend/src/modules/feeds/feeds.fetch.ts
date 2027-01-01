import type { FeedCacheValidators } from '@frontpage/shared';
import { env } from '../../config/env';
import { BadGatewayError, TooManyRequestsError } from '../../errors';
import { createHostLimiter, DEFAULT_MAX_BYTES, fetchFeed, readFeed, type FetchFeedResult, type ReadFeed } from '../../lib/feed';

export type NotModifiedResult = Extract<FetchFeedResult, { notModified: true }>;

export type FreshResult = Extract<FetchFeedResult, { notModified: false }>;

export type Validators = Partial<FeedCacheValidators>;

// How long a fetch waits for a free slot on its feed's host, and the wait we then suggest to the reader.
const HOST_WAIT_MS = 5_000;
const HOST_BUSY_RETRY_AFTER_SECONDS = 5;

// A site that took this long to send a feed (4 s; most take under one) makes the feed count as slow for a day.
const SLOW_MS = 0.4 * env.FEED_FETCH_TIMEOUT_MS;
const SLOW_FOR_MS = 24 * 60 * 60 * 1000;
// So does one that takes this long to read, however quickly it came (most take under 0.1 s): feeds are read one after the other.
const SLOW_READ_MS = 1_000;

/** The per-host limit shared by every fetch in this process: subscribing, manual retries and the background refresh. */
export const hostLimiter = createHostLimiter({
    maxConcurrent: env.FEED_HOST_MAX_CONCURRENT,
    minIntervalMs: env.FEED_HOST_MIN_INTERVAL_MS,
});

// The slow feeds' addresses → until when they count as slow. Only in this process, as the limit above: after a restart they are
// learnt again.
const slowFeeds = new Map<string, number>();

/**
 * The addresses of the feeds that were slow in the last day, for the background refresh (feeds.refresh.ts).
 *
 * @returns The addresses, as they were asked for.
 */
export function slowFeedUrls(): string[] {
    for (const [url, until] of slowFeeds) {
        if (until <= Date.now())
            slowFeeds.delete(url);
    }

    return [...slowFeeds.keys()];
}

/**
 * The one way the server downloads a feed (subscribe, manual retry, background refresh): at most FEED_HOST_MAX_CONCURRENT
 * fetches per host, with the server's fetch settings. Of a feed over the size limit only the start is downloaded, one byte
 * past the limit: {@link readFetchedFeed} tells by that.
 *
 * @param url - The feed URL.
 * @param validators - The ETag / Last-Modified from the last fetch, so an unchanged feed answers 304.
 * @param signal - Stops the wait for a slot and the download; they then reject with the signal's reason.
 * @param timeoutMs - Another download timeout than FEED_FETCH_TIMEOUT_MS.
 * @returns What {@link fetchFeed} returns.
 * @throws {TooManyRequestsError} `rate_limited` (429, Retry-After 5) when the host has no free slot within 5 seconds.
 * @throws {HttpError} The feed's own error from {@link fetchFeed}.
 */
export async function fetchUpstream(url: URL, validators: Validators, signal?: AbortSignal, timeoutMs = env.FEED_FETCH_TIMEOUT_MS): Promise<FetchFeedResult> {
    const release = await hostLimiter.acquire(url.hostname, HOST_WAIT_MS, signal);

    if (!release) {
        throw new TooManyRequestsError('rate_limited', `Too many requests to ${url.hostname} right now. Try again in a few seconds.`, {
            retryAfterSeconds: HOST_BUSY_RETRY_AFTER_SECONDS,
        });
    }

    // From here, so a wait for a place on the host doesn't make a quick feed slow.
    const startedAt = performance.now();

    try {
        return await fetchFeed(url, {
            ...validators,
            timeoutMs,
            readAtMost: DEFAULT_MAX_BYTES + 1,
            userAgent: env.FEED_USER_AGENT,
            allowLoopback: env.FEED_ALLOW_LOOPBACK,
            signal,
        });
    } finally {
        release();

        if (performance.now() - startedAt >= SLOW_MS)
            slowFeeds.set(url.href, Date.now() + SLOW_FOR_MS);
    }
}

/**
 * The error for a 304 there is no stored copy to answer with.
 *
 * @param detail - Why, e.g. "to a request without validators".
 * @returns `http_5xx` (502) with upstream status 304.
 */
export function unexpectedNotModifiedError(detail: string): BadGatewayError {
    return new BadGatewayError('http_5xx', `The feed server answered 304 ${detail}`, { upstreamStatus: 304 });
}

/**
 * Reads a fresh download into a feed, outside this process ({@link readFeed}): of one over the size limit, the
 * items that came in whole.
 *
 * @param result - The download.
 * @param requestedUrl - The URL asked for, kept beside the final URL.
 * @returns The feed.
 * @throws {UnprocessableEntityError} `not_a_feed` / `parse_error` / `too_large` (422) from {@link readFeed}.
 */
export async function readFetchedFeed({ bytes, contentType, finalUrl }: FreshResult, requestedUrl: string): Promise<ReadFeed> {
    const feed = await readFeed({ bytes, contentType, url: finalUrl, requestedUrl, isCut: bytes.length > DEFAULT_MAX_BYTES, now: Date.now() });

    if (feed.readMs >= SLOW_READ_MS)
        slowFeeds.set(requestedUrl, Date.now() + SLOW_FOR_MS);

    return feed;
}

/**
 * The validators to keep after a 304, which may resend only some of them.
 *
 * @param sent - What the 304 sent.
 * @param stored - What we had.
 * @returns Each one sent, else the stored one.
 */
export function keepUnsentValidators(sent: FeedCacheValidators, stored: FeedCacheValidators): FeedCacheValidators {
    return {
        etag: sent.etag ?? stored.etag,
        lastModified: sent.lastModified ?? stored.lastModified,
    };
}
