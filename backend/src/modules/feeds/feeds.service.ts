import type { FeedCacheValidators, FetchFeedResponse, NormalizedFeed } from '@frontpage/shared';
import { parseFeedUrl } from '../../lib/feed';
import { fetchUpstream, keepUnsentValidators, readFetchedFeed, unexpectedNotModifiedError, type FreshResult, type NotModifiedResult, type Validators } from './feeds.fetch';

interface CacheEntry { validators: FeedCacheValidators; feed: NormalizedFeed }

// At most about 50 × 512 KB of feeds in memory; by count alone, 5 MB feeds could fill gigabytes.
const CACHE_LIMIT = 50;
const CACHE_MAX_FEED_BYTES = 512 * 1024;

const cache = new Map<string, CacheEntry>();

/**
 * Answers /api/fetch: fetches a feed and normalizes it, without storing it.
 *
 * @remarks The last good result per URL is kept in a small LRU cache (a Map in use order; at most 50 URLs, feeds up to
 * 512 KB), under both the requested and the final URL, so an upstream 304 "not modified" can still be answered with a
 * feed.
 * @param input - The feed URL as the reader typed it.
 * @param clientValidators - The client's If-None-Match / If-Modified-Since; the cached ones are sent when it has none.
 * @returns The feed, whether it was a 304, the validators and any redirect.
 * @throws {BadRequestError} `invalid_url` (400) for a URL {@link parseFeedUrl} refuses.
 * @throws {HttpError} The feed's error, or `rate_limited` (429) when its host is busy.
 */
export async function getFeed(input: string | undefined, clientValidators: Validators = {}): Promise<FetchFeedResponse> {
    const url = parseFeedUrl(input);
    const cached = readCache(url.href);
    const validators = hasValidators(clientValidators) ? clientValidators : (cached?.validators ?? {});

    const result = await fetchUpstream(url, validators);

    if (!result.notModified)
        return answerFresh(url, result);

    const entry = cached ?? readCache(result.finalUrl);

    if (entry)
        return answerNotModified(result, entry);

    // Upstream says the client's copy is current but we have none, so ask again without validators (if we sent any).
    const full = hasValidators(validators) ? await fetchUpstream(url, {}) : result;

    if (full.notModified)
        throw unexpectedNotModifiedError('without a cached copy');

    return answerFresh(url, full);
}

/** Empties the feed cache; tests call it so one test's cached feed can't affect the next. */
export function clearFeedCache(): void {
    cache.clear();
}

/**
 * Reads the cache, marking the entry as most recently used.
 *
 * @param key - A feed URL.
 * @returns The cached entry, or undefined.
 */
function readCache(key: string): CacheEntry | undefined {
    const entry = cache.get(key);

    if (entry)
        writeCache(key, entry);

    return entry;
}

/**
 * Whether there's anything to send as If-None-Match / If-Modified-Since.
 *
 * @param validators - The ETag / Last-Modified, if any.
 * @returns True when either is set.
 */
function hasValidators(validators: Validators): boolean {
    return Boolean(validators.etag || validators.lastModified);
}

/**
 * Answers with a fresh download, caching it under both the requested and the final URL when it is at most 512 KB.
 *
 * @param requestedUrl - The URL asked for.
 * @param result - The download.
 * @returns The response body.
 */
function answerFresh(requestedUrl: URL, result: FreshResult): FetchFeedResponse {
    const fetchedAt = new Date().toISOString();
    const feed = readFetchedFeed(result, requestedUrl.href);

    const entry = { validators: result.validators, feed };

    if (result.bytes.byteLength <= CACHE_MAX_FEED_BYTES) {
        writeCache(requestedUrl.href, entry);
        writeCache(result.finalUrl, entry);
    }

    return { feed, fetchedAt, notModified: false, cache: result.validators, redirect: result.redirect };
}

/**
 * Answers a 304 with the cached feed.
 *
 * @param result - The 304.
 * @param entry - The cached feed.
 * @returns The response body, with `notModified: true`.
 */
function answerNotModified(result: NotModifiedResult, entry: CacheEntry): FetchFeedResponse {
    const validators = keepUnsentValidators(result.validators, entry.validators);

    return { feed: entry.feed, fetchedAt: new Date().toISOString(), notModified: true, cache: validators, redirect: result.redirect };
}

/**
 * Saves an entry as most recently used, and evicts the oldest past CACHE_LIMIT (a Map keeps insertion order, so the
 * first key is the oldest).
 *
 * @param key - A feed URL.
 * @param entry - The feed and its validators.
 */
function writeCache(key: string, entry: CacheEntry) {
    cache.delete(key);
    cache.set(key, entry);

    const oldestKey = cache.keys().next().value;

    if (cache.size > CACHE_LIMIT && oldestKey !== undefined)
        cache.delete(oldestKey);
}
