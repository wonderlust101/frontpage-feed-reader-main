// The one way the server downloads a feed (preview, subscribe, background refresh): at most FEED_HOST_MAX_CONCURRENT
// fetches per host with the server's fetch settings, then the bytes read into a NormalizedFeed.

import type { FeedCacheValidators, NormalizedFeed } from '@frontpage/shared';
import { env } from '../../config/env';
import { BadGatewayError, TooManyRequestsError } from '../../errors';
import { createHostLimiter, decodeFeed, fetchFeed, normalizeFeed, type FetchFeedResult } from '../../lib/feed';

export type NotModifiedResult = Extract<FetchFeedResult, { notModified: true }>;

export type FreshResult = Extract<FetchFeedResult, { notModified: false }>;

export type Validators = Partial<FeedCacheValidators>;

// How long a fetch waits for a free slot on its feed's host, and the wait we then suggest to the reader.
const HOST_WAIT_MS = 5_000;
const HOST_BUSY_RETRY_AFTER_SECONDS = 5;

// Shared by every fetch in this process: the API, subscribing and the background refresh.
export const hostLimiter = createHostLimiter({
    maxConcurrent: env.FEED_HOST_MAX_CONCURRENT,
    minIntervalMs: env.FEED_HOST_MIN_INTERVAL_MS,
});

// Downloads the feed with the server's fetch settings, sending `validators` so an unchanged feed is a 304. Throws
// `rate_limited` (429) when its host has no free slot within HOST_WAIT_MS.
export async function fetchUpstream(url: URL, validators: Validators): Promise<FetchFeedResult> {
    const release = await hostLimiter.acquire(url.hostname, HOST_WAIT_MS);

    if (!release) {
        throw new TooManyRequestsError('rate_limited', `Too many requests to ${url.hostname} right now. Try again in a few seconds.`, {
            retryAfterSeconds: HOST_BUSY_RETRY_AFTER_SECONDS,
        });
    }

    try {
        return await fetchFeed(url, {
            ...validators,
            timeoutMs: env.FEED_FETCH_TIMEOUT_MS,
            userAgent: env.FEED_USER_AGENT,
            allowLoopback: env.FEED_ALLOW_LOOPBACK,
        });
    } finally {
        release();
    }
}

// A 304 we have no stored copy to answer with; `detail` says why.
export function unexpectedNotModifiedError(detail: string): BadGatewayError {
    return new BadGatewayError('http_5xx', `The feed server answered 304 ${detail}`, { upstreamStatus: 304 });
}

export function readFetchedFeed(result: FreshResult, requestedUrl: string): NormalizedFeed {
    const xml = decodeFeed(result.bytes, result.contentType);

    return normalizeFeed(xml, { url: result.finalUrl, requestedUrl });
}

// A 304 may resend only some validators; the stored value stands for the rest.
export function keepUnsentValidators(sent: FeedCacheValidators, stored: FeedCacheValidators): FeedCacheValidators {
    return {
        etag: sent.etag ?? stored.etag,
        lastModified: sent.lastModified ?? stored.lastModified,
    };
}
