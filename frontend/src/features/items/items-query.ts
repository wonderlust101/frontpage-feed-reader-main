// An article list's queries: the list, page by page, the item totals and one article read in a list. The keys and
// the rules they are read by live in lib/query/, so another visitor's library builds the same ones.

import { MAX_ITEM_PAGE_SIZE, type ItemListResponse, type ItemResponse } from '@frontpage/shared';
import { queryOptions } from '@tanstack/react-query';
import { apiQuery } from '@/lib/api/browser';
import { articleQuery, itemCountsQuery, listQuery } from '@/lib/query/item-queries';
import { itemsKey, newItemsKey, type ItemScope, type ScopeIds } from '@/lib/query/keys';
import { itemListPath, itemPath } from './item-list-path';
import type { ListData } from './read-state';

export { itemCountsQuery, itemsKey, type ItemScope, type ScopeIds };

export function itemsQuery(scope: ScopeIds, firstPage: ItemListResponse | null, unreadOnly = false) {
    return listQuery(scope, firstPage, unreadOnly, (cursor, signal) => apiQuery<ItemListResponse>(itemListPath(scope, cursor, unreadOnly), signal));
}

// "The look": the start of a list again, asked once each time the reader's articles grow in number. It only counts what the
// list on screen is missing, until the reader asks for it (new-articles.ts). As long as the API gives; and where the list
// goes on past that, a second page with only what arrived since it was read, as an article can come late with an old date.
export function newItemsQuery(scope: ScopeIds, unreadOnly: boolean, itemTotal: number) {
    return queryOptions({
        queryKey: newItemsKey(scope, unreadOnly, itemTotal),
        queryFn: async ({ client, signal }): Promise<ListData> => {
            const start = await apiQuery<ItemListResponse>(itemListPath(scope, null, unreadOnly, MAX_ITEM_PAGE_SIZE), signal);
            const since = client.getQueryData<ListData>(itemsKey(scope, unreadOnly))?.pages[0]?.asOf;

            if (start.nextCursor === null || since === undefined)
                return { pages: [start], pageParams: [null] };

            const late = await apiQuery<ItemListResponse>(itemListPath(scope, start.nextCursor, unreadOnly, MAX_ITEM_PAGE_SIZE, since), signal);

            return { pages: [start, late], pageParams: [null, start.nextCursor] };
        },
        staleTime: Infinity,
    });
}

export function itemQuery(scope: ScopeIds, shortId: string, first: ItemResponse | null = null) {
    return articleQuery(scope, shortId, first, (signal) => apiQuery<ItemResponse>(itemPath(scope, shortId), signal));
}
