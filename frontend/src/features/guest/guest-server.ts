// A guest's server reads, from Next's public cache: the same for every visitor, so no cookie or header goes along. A
// failed answer throws, so an error is never kept as "no articles".

import 'server-only';
import type { GuestFeedListResponse, ItemListResponse, ItemResponse } from '@frontpage/shared';
import { cacheLife } from 'next/cache';
import type { ItemScope } from '@/lib/query/keys';
import { guestItemListPath, guestItemPath, isGuestScope, UUID_PATTERN } from './guest-scope';

const REQUEST_TIMEOUT_MS = 5000;

// A list's first page; null for a scope outside the catalogue (checked before the cache, so bad input makes no entry) or
// one the API doesn't know.
export async function readGuestFirstPage(scope: ItemScope): Promise<ItemListResponse | null> {
    return isGuestScope(scope) ? cachedGet<ItemListResponse>(guestItemListPath(scope, null)) : null;
}

// One article and its neighbours in the scope; null when the input isn't valid or the API has no such article.
export async function readGuestItem(scope: ItemScope, itemId: string): Promise<ItemResponse | null> {
    return isGuestScope(scope) && UUID_PATTERN.test(itemId) ? cachedGet<ItemResponse>(guestItemPath(scope, itemId)) : null;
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

    if (res.status === 404)
        return null;

    if (!res.ok)
        throw new Error(`Guest read failed with status ${res.status}`);

    return (await res.json()) as T;
}

function guestGet(path: string): Promise<Response> {
    return fetch(`${process.env.API_URL}${path}`, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
}
