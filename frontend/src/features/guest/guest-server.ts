// A guest's server reads, from Next's public cache: the same for every visitor, so no visitor's cookie goes along. A
// failed answer throws, so an error is never kept as "no articles".

import 'server-only';
import type { GuestFeedListResponse, ItemListResponse, ItemResponse } from '@frontpage/shared';
import { cacheLife } from 'next/cache';
import type { ItemScope } from '@/lib/query/keys';
import { guestItemListPath, guestItemPath, isGuestScope, UUID_PATTERN } from './guest-scope';

const REQUEST_TIMEOUT_MS = 5000;

// The API's own not-found codes: any other 404 (a platform router's, mid-deploy) is an error, never cached as missing.
const NOT_FOUND_CODES = new Set(['item_not_found', 'feed_not_found', 'category_not_found']);

// A list's first page; null for a scope outside the catalogue (checked before the cache, so bad input makes no entry) or
// one the API doesn't know.
export async function readGuestFirstPage(scope: ItemScope): Promise<ItemListResponse | null> {
    return isGuestScope(scope) ? cachedGet<ItemListResponse>(guestItemListPath(scope, null)) : null;
}

// One article and its neighbours in the scope; null when the input isn't valid, the list isn't the catalogue's, or the
// API has no such article. The list check keeps random feed ids from making cache entries and API calls.
export async function readGuestItem(scope: ItemScope, itemId: string): Promise<ItemResponse | null> {
    if (!UUID_PATTERN.test(itemId) || !(await isGuestList(scope)))
        return null;

    return cachedGet<ItemResponse>(guestItemPath(scope, itemId));
}

// Whether the scope is one of the catalogue's lists: All items, one of its categories, or one of its feeds.
export async function isGuestList(scope: ItemScope): Promise<boolean> {
    if (!isGuestScope(scope))
        return false;

    return scope.kind !== 'feed' || (await readGuestFeeds()).feeds.some((feed) => feed.id === scope.id);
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
