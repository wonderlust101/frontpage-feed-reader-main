// A guest's reads in the browser, under the reader's cache keys so the shared list and reader code finds them. No cookie
// is sent, and the device's read marks are laid over every answer (the guest API calls everything unread).

import type { GuestFeedListResponse, ItemCountsResponse, ItemListResponse, ItemNeighbour, ItemResponse, ItemSummary } from '@frontpage/shared';
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import { apiQuery } from '@/lib/api/browser';
import { CATEGORIES_KEY, ITEM_COUNTS_KEY, itemKey, itemsKey, PREFERENCES_KEY, SUBSCRIPTIONS_KEY, type ScopeIds } from '@/lib/query/keys';
import { readGuestLayouts } from './guest-layouts';
import { guestCategories, guestPreferences, guestSubscriptions } from './guest-library';
import { guestItemListPath, guestItemPath } from './guest-scope';
import { isNeighbourRead, isUnread, type ReadMarks } from './read-marks';

const OMIT = { credentials: 'omit' } as const;

// The guest's feeds have no reader twin; the shell builds its categories and subscriptions from them.
export const GUEST_FEEDS_KEY = ['guest-feeds'] as const;

const withDeviceReads = (items: ItemSummary[], marks: ReadMarks) => items.map((item) => ({ ...item, isRead: !isUnread(item, marks) }));

const neighbourRead = (neighbour: ItemNeighbour | null, marks: ReadMarks) => neighbour && { ...neighbour, isRead: isNeighbourRead(neighbour.id, marks) };

// As the reader's itemsQuery: it keeps still, and an offline read fails at once. With Unread only, read rows are left out.
export function guestItemsQuery(scope: ScopeIds, firstPage: ItemListResponse | null, unreadOnly: boolean, readMarks: () => ReadMarks) {
    return infiniteQueryOptions({
        queryKey: itemsKey(scope, unreadOnly),
        queryFn: async ({ pageParam, signal }) => {
            const page = await apiQuery<ItemListResponse>(guestItemListPath(scope, pageParam), signal, OMIT);
            const items = withDeviceReads(page.items, readMarks());

            return { ...page, items: unreadOnly ? items.filter((item) => !item.isRead) : items };
        },
        initialPageParam: null as string | null,
        getNextPageParam: (last) => last.nextCursor,
        ...(firstPage && { initialData: { pages: [firstPage], pageParams: [null] }, initialDataUpdatedAt: Date.parse(firstPage.asOf) }),
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        refetchOnMount: false,
        networkMode: 'always',
        select: (data) => {
            const seen = new Set<string>();

            return data.pages.flatMap((page) => page.items).filter((item: ItemSummary) => !seen.has(item.id) && seen.add(item.id));
        },
    });
}

export function guestItemQuery(scope: ScopeIds, shortId: string, first: ItemResponse | null, readMarks: () => ReadMarks) {
    return queryOptions({
        queryKey: itemKey(scope, shortId),
        queryFn: async ({ signal }) => {
            const response = await apiQuery<ItemResponse>(guestItemPath(scope, shortId), signal, OMIT);
            const marks = readMarks();

            return {
                item: { ...response.item, isRead: !isUnread(response.item, marks) },
                newer: neighbourRead(response.newer, marks),
                older: neighbourRead(response.older, marks),
            };
        },
        ...(first && { initialData: first }),
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        refetchOnMount: (query) => query.state.isInvalidated,
        networkMode: 'always',
    });
}

export const GUEST_SINCE_KEY = ['guest-counts'] as const;

// The API's counts of what was first seen since one cut-off, kept per cut-off so a read mark needs no new call.
export function guestSinceQuery(since: string) {
    return queryOptions({
        queryKey: [...GUEST_SINCE_KEY, since],
        queryFn: ({ signal }) => apiQuery<ItemCountsResponse>(`/api/guest/items/counts?since=${encodeURIComponent(since)}`, signal, OMIT),
    });
}

// The shell alone writes the counts (useGuestLibrary, from guestSinceQuery's answers and the marks): this read never fetches.
export const guestCountsQuery = queryOptions({
    queryKey: ITEM_COUNTS_KEY,
    queryFn: (): Promise<ItemCountsResponse> => Promise.reject(new Error('The guest shell writes the counts')),
    enabled: false,
});

// The catalogue doesn't change during a visit, so it and the lists built from it are never read again.
export const guestFeedsQuery = queryOptions({
    queryKey: GUEST_FEEDS_KEY,
    queryFn: ({ signal }) => apiQuery<GuestFeedListResponse>('/api/guest/feeds', signal, OMIT),
    staleTime: Infinity,
});

// The categories' unread counts come from the counts already worked out (the shell keeps them current).
export const guestCategoriesQuery = queryOptions({
    queryKey: CATEGORIES_KEY,
    queryFn: async ({ client }) => {
        const { feeds } = await client.fetchQuery(guestFeedsQuery);

        return guestCategories(feeds, readGuestLayouts(), client.getQueryData<ItemCountsResponse>(ITEM_COUNTS_KEY) ?? null);
    },
    staleTime: Infinity,
});

export const guestSubscriptionsQuery = queryOptions({
    queryKey: SUBSCRIPTIONS_KEY,
    queryFn: async ({ client }) => guestSubscriptions((await client.fetchQuery(guestFeedsQuery)).feeds, readGuestLayouts()),
    staleTime: Infinity,
});

export const guestPreferencesQuery = queryOptions({
    queryKey: PREFERENCES_KEY,
    queryFn: () => guestPreferences(readGuestLayouts()),
    staleTime: Infinity,
});
