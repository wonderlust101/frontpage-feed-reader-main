// The rules every article list and every article is read by, whoever's they are: a reader's (features/items) and a guest's
// (features/guest) pass how one is fetched. Here because a feature never imports another.

import type { ItemCountsResponse, ItemListResponse, ItemResponse } from '@frontpage/shared';
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import { ITEM_COUNTS_KEY, itemKey, itemsKey, type ScopeIds } from './keys';

// `firstPage` is the server's read of the first page (null: the browser reads it). The list keeps still: reads on focus,
// reconnect or remount would push rows down, and an offline read must fail at once, not wait.
export function listQuery(
    scope: ScopeIds,
    firstPage: ItemListResponse | null,
    unreadOnly: boolean,
    readPage: (cursor: string | null, signal: AbortSignal) => Promise<ItemListResponse>,
) {
    return infiniteQueryOptions({
        queryKey: itemsKey(scope, unreadOnly),
        queryFn: ({ pageParam, signal }) => readPage(pageParam, signal),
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

            return data.pages.flatMap((page) => page.items).filter((item) => !seen.has(item.id) && seen.add(item.id));
        },
    });
}

// One article and its neighbours in the list. `first` is the server's read (null: none). It keeps still as the list
// does; a reload of the lists (reloadList) reads it again, now or when it next shows.
export function articleQuery(scope: ScopeIds, shortId: string, first: ItemResponse | null, read: (signal: AbortSignal) => Promise<ItemResponse>) {
    return queryOptions({
        queryKey: itemKey(scope, shortId),
        queryFn: ({ signal }) => read(signal),
        ...(first && { initialData: first }),
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        // A copy a reload marked old (a rename, an unsubscribe) is read again when next shown, drawn meanwhile.
        refetchOnMount: (query) => query.state.isInvalidated,
        networkMode: 'always',
    });
}

// The totals under a list's title. Never asked for by themselves: a reader's come with the categories
// (categories-query.ts), and a guest's shell works them out from the marks on the device (use-guest-library.ts).
export const itemCountsQuery = queryOptions({
    queryKey: ITEM_COUNTS_KEY,
    queryFn: (): Promise<ItemCountsResponse> => Promise.reject(new Error('The counts are written, not read')),
    enabled: false,
});
