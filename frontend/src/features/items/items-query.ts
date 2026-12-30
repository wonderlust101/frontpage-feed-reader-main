// An article list's queries: the list, page by page, the item totals and one article read in a list. The keys and
// the rules they are read by live in lib/query/, so another visitor's library builds the same ones.

import { MAX_ITEM_PAGE_SIZE, type ItemCountsResponse, type ItemListResponse, type ItemResponse } from '@frontpage/shared';
import { queryOptions } from '@tanstack/react-query';
import { apiQuery } from '@/lib/api/browser';
import { articleQuery, listQuery } from '@/lib/query/item-queries';
import { ITEM_COUNTS_KEY, itemsKey, newItemsKey, type ItemScope, type ScopeIds } from '@/lib/query/keys';
import { itemListPath, itemPath } from './item-list-path';

export { itemsKey, type ItemScope, type ScopeIds };

export function itemsQuery(scope: ScopeIds, firstPage: ItemListResponse | null, unreadOnly = false) {
    return listQuery(scope, firstPage, unreadOnly, (cursor, signal) => apiQuery<ItemListResponse>(itemListPath(scope, cursor, unreadOnly), signal));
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

export function itemQuery(scope: ScopeIds, shortId: string, first: ItemResponse | null = null) {
    return articleQuery(scope, shortId, first, (signal) => apiQuery<ItemResponse>(itemPath(scope, shortId), signal));
}

export const itemCountsQuery = queryOptions({
    queryKey: ITEM_COUNTS_KEY,
    queryFn: ({ signal }) => apiQuery<ItemCountsResponse>('/api/items/counts', signal),
});
