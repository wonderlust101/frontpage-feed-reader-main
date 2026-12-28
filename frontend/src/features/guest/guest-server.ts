// A guest's server reads, from Next's public cache: the same for every visitor, so no visitor's cookie goes along. A
// failed answer throws, so an error is never kept as "no articles".

import 'server-only';
import { SHORT_ID_PATTERN, type GuestFeedListResponse, type GuestFeedSummary, type ItemCountsResponse, type ItemListResponse, type ItemResponse } from '@frontpage/shared';
import { cacheLife } from 'next/cache';
import type { ScopeIds } from '@/lib/query/keys';
import { guestItemListPath, guestItemPath, isGuestScope } from './guest-scope';

const REQUEST_TIMEOUT_MS = 5000;

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const MINUTE_MS = 60 * 1000;

// The API's own not-found codes: any other 404 (a platform router's, mid-deploy) is an error, never cached as missing.
const NOT_FOUND_CODES = new Set(['item_not_found', 'feed_not_found', 'category_not_found']);

// A list's first page; null for a scope outside the catalogue (checked before the cache, so bad input makes no entry) or
// one the API doesn't know.
export async function readGuestFirstPage(scope: ScopeIds): Promise<ItemListResponse | null> {
    return isGuestScope(scope) ? cachedGet<ItemListResponse>(guestItemListPath(scope, null)) : null;
}

// One article (by its short id) and its neighbours in the scope; null when the input isn't valid, the list isn't the
// catalogue's, or the API has no such article. The list check keeps random feed ids from making cache entries and API calls.
export async function readGuestItem(scope: ScopeIds, shortId: string): Promise<ItemResponse | null> {
    if (!SHORT_ID_PATTERN.test(shortId) || !(await isGuestList(scope)))
        return null;

    return cachedGet<ItemResponse>(guestItemPath(scope, shortId));
}

// How many new articles a feed brought in the last 7 days; null for a feed outside the catalogue.
export async function readGuestWeekCount(feedId: string): Promise<number | null> {
    return (await readGuestWeek()).feeds.find((feed) => feed.feedId === feedId)?.unread ?? null;
}

// Every feed's at once: the API calls what it first saw since then unread. The time is made in here, so it is one cache entry.
async function readGuestWeek(): Promise<ItemCountsResponse> {
    'use cache';

    cacheLife('guest');

    // To the minute, as the endpoint asks, so reads within one share an address.
    const since = new Date(Math.floor((Date.now() - WEEK_MS) / MINUTE_MS) * MINUTE_MS);
    const res = await guestGet(`/api/guest/items/counts?since=${since.toISOString()}`);

    if (!res.ok)
        throw new Error(`Guest counts read failed with status ${res.status}`);

    return (await res.json()) as ItemCountsResponse;
}

// Whether the scope is one of the catalogue's lists: All Items, one of its categories, or one of its feeds.
async function isGuestList(scope: ScopeIds): Promise<boolean> {
    if (!isGuestScope(scope))
        return false;

    return scope.kind !== 'feed' || (await readGuestFeeds()).feeds.some((feed) => feed.id === scope.id);
}

// The catalogue feed an address names, by its slug; null for none. A failed read throws to the error page (FR-10), rather
// than calling a catalogue feed missing.
export async function readGuestFeedAt(slug: string): Promise<GuestFeedSummary | null> {
    return (await readGuestFeeds()).feeds.find((feed) => feed.slug === slug) ?? null;
}

export async function readGuestFeeds(): Promise<GuestFeedListResponse> {
    'use cache';

    cacheLife('guest');

    const res = await guestGet('/api/guest/feeds');

    if (!res.ok)
        throw new Error(`Guest feeds read failed with status ${res.status}`);

    return (await res.json()) as GuestFeedListResponse;
}

async function cachedGet<T>(path: string): Promise<T | null> {
    'use cache';

    cacheLife('guest');

    const res = await guestGet(path);

    if (res.status === 404 && (await isApiNotFound(res)))
        return null;

    if (!res.ok)
        throw new Error(`Guest read failed with status ${res.status}`);

    return (await res.json()) as T;
}

// With the server's key, the guest API skips its per-IP limit: every visitor's uncached read comes from this one address.
function guestGet(path: string): Promise<Response> {
    const key = process.env.GUEST_SERVER_KEY;

    return fetch(`${process.env.API_URL}${path}`, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), ...(key && { headers: { 'X-Guest-Server-Key': key } }) });
}

async function isApiNotFound(res: Response): Promise<boolean> {
    const body = (await res.json().catch(() => null)) as { error?: { code?: unknown } } | null;

    return NOT_FOUND_CODES.has(String(body?.error?.code));
}
