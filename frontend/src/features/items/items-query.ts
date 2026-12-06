// What an article list shows: everything, one category (Uncategorized is the id UNCATEGORIZED) or one feed. Also its
// queries: the list, page by page, and the item totals.

import type { ItemCountsResponse, ItemListResponse, ItemSummary } from '@frontpage/shared';
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import { apiQuery } from '@/lib/api/browser';
import { ITEM_COUNTS_KEY, ITEMS_KEY } from '@/lib/query/keys';
import { itemListPath } from './item-list-path';

export type ItemScope = { kind: 'all' } | { kind: 'category'; id: string } | { kind: 'feed'; id: string };

export function itemsKey(scope: ItemScope) {
    return scope.kind === 'all' ? ([...ITEMS_KEY, 'all'] as const) : ([...ITEMS_KEY, scope.kind, scope.id] as const);
}

// `firstPage` is the server's read of the first page (null: the browser reads it). The list keeps still: reads on focus,
// reconnect or remount would push rows down, and an offline read must fail at once, not wait.
export function itemsQuery(scope: ItemScope, firstPage: ItemListResponse | null) {
    return infiniteQueryOptions({
        queryKey: itemsKey(scope),
        queryFn: ({ pageParam, signal }) => apiQuery<ItemListResponse>(itemListPath(scope, pageParam), signal),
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

export const itemCountsQuery = queryOptions({
    queryKey: ITEM_COUNTS_KEY,
    queryFn: ({ signal }) => apiQuery<ItemCountsResponse>('/api/items/counts', signal),
});
