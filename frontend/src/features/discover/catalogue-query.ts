// Discover's feeds in the browser, to look through as the reader types: the public catalogue, so no cookie is sent.

import type { GuestFeedListResponse, ItemCountsResponse } from '@frontpage/shared';
import { queryOptions } from '@tanstack/react-query';
import { apiQuery } from '@/lib/api/browser';

const MINUTE_MS = 60_000;

const WEEK_MS = 7 * 24 * 60 * MINUTE_MS;

const OMIT = { credentials: 'omit' } as const;

// Offline they fail at once, so what shows never waits for them.
const KEPT = { staleTime: 5 * MINUTE_MS, networkMode: 'always' } as const;

export const catalogueQuery = queryOptions({
    queryKey: ['catalogue'],
    queryFn: ({ signal }) => apiQuery<GuestFeedListResponse>('/api/guest/feeds', signal, OMIT),
    ...KEPT,
});

// Each feed's `unread` is what it brought in the last 7 days: the API calls what it first saw since then unread.
export const catalogueWeekQuery = queryOptions({
    queryKey: ['catalogue-week'],
    queryFn: ({ signal }) => {
        // To the minute, as the endpoint asks, so reads within one share an address.
        const since = new Date(Math.floor((Date.now() - WEEK_MS) / MINUTE_MS) * MINUTE_MS);

        return apiQuery<ItemCountsResponse>(`/api/guest/items/counts?since=${since.toISOString()}`, signal, OMIT);
    },
    ...KEPT,
});
