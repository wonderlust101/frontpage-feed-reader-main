// An article list's queries: the list, page by page, the item totals and one article read in a list. The keys live in
// lib/query/keys.ts, so another visitor's library builds the same ones.

import { MAX_ITEM_PAGE_SIZE, type ItemCountsResponse, type ItemListResponse, type ItemResponse, type ItemSummary } from '@frontpage/shared';
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import { apiQuery } from '@/lib/api/browser';
import { ITEM_COUNTS_KEY, itemKey, itemsKey, newItemsKey, type ItemScope, type ScopeIds } from '@/lib/query/keys';
import { itemListPath, itemPath } from './item-list-path';

export { itemsKey, type ItemScope, type ScopeIds };

// `firstPage` is the server's read of the first page (null: the browser reads it). The list keeps still: reads on focus,
// reconnect or remount would push rows down, and an offline read must fail at once, not wait.
export function itemsQuery(scope: ScopeIds, firstPage: ItemListResponse | null, unreadOnly = false) {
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

// "The look": the start of a list again, asked once each time the reader's articles grow in number. It only counts what the
// list on screen is missing, until the reader asks for it (new-articles.ts). As long as the API gives, since a late article
// can belong well down the list.
export function newItemsQuery(scope: ScopeIds, unreadOnly: boolean, itemTotal: number) {
    return queryOptions({
        queryKey: newItemsKey(scope, unreadOnly, itemTotal),
        queryFn: ({ signal }) => apiQuery<ItemListResponse>(itemListPath(scope, null, unreadOnly, MAX_ITEM_PAGE_SIZE), signal),
        staleTime: Infinity,
    });
}

// One article and its neighbours in the list. `first` is the server's read (null: none). It keeps still as the list
// does; a reload of the lists (reloadList) reads it again, now or when it next shows.
export function itemQuery(scope: ScopeIds, shortId: string, first: ItemResponse | null = null) {
    return queryOptions({
        queryKey: itemKey(scope, shortId),
        queryFn: ({ signal }) => apiQuery<ItemResponse>(itemPath(scope, shortId), signal),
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
