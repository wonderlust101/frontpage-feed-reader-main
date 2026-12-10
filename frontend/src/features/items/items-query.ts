// What an article list shows: everything, one category (Uncategorized is the id UNCATEGORIZED) or one feed. Also its
// queries: the list, page by page, the item totals and one article read in a list.

import type { ItemCountsResponse, ItemListResponse, ItemResponse, ItemSummary } from '@frontpage/shared';
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import { apiQuery } from '@/lib/api/browser';
import { ITEM_COUNTS_KEY, ITEM_KEY, ITEMS_KEY } from '@/lib/query/keys';
import { itemListPath, itemPath } from './item-list-path';

export type ItemScope = { kind: 'all' } | { kind: 'category'; id: string } | { kind: 'feed'; id: string };

// The filtered list is its own entry under the full list's key, so a prefix match (mark all, say) reaches both.
export function itemsKey(scope: ItemScope, unreadOnly = false) {
    const key = scope.kind === 'all' ? [...ITEMS_KEY, 'all'] : [...ITEMS_KEY, scope.kind, scope.id];

    return unreadOnly ? [...key, 'unread'] : key;
}

// `firstPage` is the server's read of the first page (null: the browser reads it). The list keeps still: reads on focus,
// reconnect or remount would push rows down, and an offline read must fail at once, not wait.
export function itemsQuery(scope: ItemScope, firstPage: ItemListResponse | null, unreadOnly = false) {
    return infiniteQueryOptions({
        queryKey: itemsKey(scope, unreadOnly),
        queryFn: ({ pageParam, signal }) => apiQuery<ItemListResponse>(itemListPath(scope, pageParam, unreadOnly), signal),
        initialPageParam: null as string | null,
        getNextPageParam: (last) => last.nextCursor,
        ...(firstPage && { initialData: { pages: [firstPage], pageParams: [null] }, initialDataUpdatedAt: Date.parse(firstPage.asOf) }),
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        refetchOnMount: false,
        networkMode: 'always',
        // An edited publish date can move an article past the cursor onto a second page: the first copy stays.
        select: (data) => {
            const seen = new Set<string>();

            return data.pages.flatMap((page) => page.items).filter((item: ItemSummary) => !seen.has(item.id) && seen.add(item.id));
        },
    });
}

// One article and its neighbours in the list. `first` is the server's read (null: none). It keeps still as the list
// does; a reload of the lists (reloadList) reads it again, now or when it next shows.
export function itemQuery(scope: ItemScope, itemId: string, first: ItemResponse | null = null) {
    return queryOptions({
        queryKey: [...ITEM_KEY, scope.kind, scope.kind === 'all' ? null : scope.id, itemId] as const,
        queryFn: ({ signal }) => apiQuery<ItemResponse>(itemPath(scope, itemId), signal),
        ...(first && { initialData: first }),
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        // A copy a reload marked old (a rename, an unsubscribe) is read again when next shown, drawn meanwhile.
        refetchOnMount: (query) => query.state.isInvalidated,
        networkMode: 'always',
    });
}

export const itemCountsQuery = queryOptions({
    queryKey: ITEM_COUNTS_KEY,
    queryFn: ({ signal }) => apiQuery<ItemCountsResponse>('/api/items/counts', signal),
});
