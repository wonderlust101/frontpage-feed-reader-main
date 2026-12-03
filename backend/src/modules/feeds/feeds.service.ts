// Answers /api/fetch. Keeps the last good result per URL in a small LRU cache (a Map in use order), so an upstream 304
// "not modified" can still be answered with a feed.

import type { FeedCacheValidators, FetchFeedResponse, NormalizedFeed } from '@frontpage/shared';
import { parseFeedUrl } from '../../lib/feed';
import { fetchUpstream, keepUnsentValidators, readFetchedFeed, unexpectedNotModifiedError, type FreshResult, type NotModifiedResult, type Validators } from './feeds.fetch';

interface CacheEntry { validators: FeedCacheValidators; feed: NormalizedFeed }

const CACHE_LIMIT = 200;

const cache = new Map<string, CacheEntry>();

// Caches under both the requested and the final URL, so an unchanged feed is just a 304 answered from the cache.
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

// Empties the feed cache; tests call it so one test's cached feed can't affect the next.
export function clearFeedCache(): void {
    cache.clear();
}

// The cached entry for a URL (or undefined); reading it also marks it as most recently used.
function readCache(key: string): CacheEntry | undefined {
    const entry = cache.get(key);

    if (entry)
        writeCache(key, entry);

    return entry;
}

function hasValidators(validators: Validators): boolean {
    return Boolean(validators.etag || validators.lastModified);
}

function answerFresh(requestedUrl: URL, result: FreshResult): FetchFeedResponse {
    const fetchedAt = new Date().toISOString();
    const feed = readFetchedFeed(result, requestedUrl.href);

    const entry = { validators: result.validators, feed };

    writeCache(requestedUrl.href, entry);
    writeCache(result.finalUrl, entry);

    return { feed, fetchedAt, notModified: false, cache: result.validators, redirect: result.redirect };
}

function answerNotModified(result: NotModifiedResult, entry: CacheEntry): FetchFeedResponse {
    const validators = keepUnsentValidators(result.validators, entry.validators);

    return { feed: entry.feed, fetchedAt: new Date().toISOString(), notModified: true, cache: validators, redirect: result.redirect };
}

// Saves an entry as most recently used and evicts the oldest past CACHE_LIMIT (a Map keeps insertion order, so the first key is the oldest).
function writeCache(key: string, entry: CacheEntry) {
    cache.delete(key);
    cache.set(key, entry);

    const oldestKey = cache.keys().next().value;

    if (cache.size > CACHE_LIMIT && oldestKey !== undefined)
        cache.delete(oldestKey);
}
