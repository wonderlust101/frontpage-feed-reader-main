// A read change as the reader's other tabs hear it (ids and scopes, never content), and how any tab lays one, its own
// or another's, over its cached lists and articles.

import type { FeedItemCount, ItemListResponse, ItemResponse } from '@frontpage/shared';
import type { QueryClient } from '@tanstack/react-query';
import { ITEM_KEY, ITEMS_KEY, NEW_ITEMS_KEY } from '@/lib/query/keys';
import type { ScopeIds } from './items-query';
import { isInScope, withItemRead, withReadMarks, withScopeRead, type ListData } from './read-state';

// `feeds`: the server's counts for the feeds it changed. `reload`: what changed can't be told (an Undo of mark all).
export type ReadChange =
    | { kind: 'marked'; itemIds: string[]; isRead: boolean; feeds: FeedItemCount[] }
    | { kind: 'scope'; scope: ScopeIds; feeds: FeedItemCount[] }
    | { kind: 'reload' };

export function markCachedItems(client: QueryClient, itemIds: Iterable<string>, isRead: boolean): void {
    const ids = new Set(itemIds);

    client.setQueriesData<ListData>({ queryKey: ITEMS_KEY }, (data) => data && withReadMarks(data, ids, isRead));
    // New articles read elsewhere aren't news. Marking a whole list leaves these alone: it marks only what its list showed.
    client.setQueriesData<ItemListResponse>(
        { queryKey: NEW_ITEMS_KEY },
        (page) => page && withReadMarks({ pages: [page], pageParams: [null] }, ids, isRead).pages[0],
    );
    client.setQueriesData<ItemResponse>({ queryKey: ITEM_KEY }, (response) => response && withItemRead(response, ids, isRead));
}

export function markCachedScope(client: QueryClient, scope: ScopeIds): void {
    client.setQueriesData<ListData>({ queryKey: ITEMS_KEY }, (data) => data && withScopeRead(data, scope));
    client.setQueriesData<ItemResponse>({ queryKey: ITEM_KEY }, (response) => response && withItemRead(response, idsInScope(response, scope), true));
}

// shortcut: a neighbour carries its feed but not its category, so a category's mark-all leaves neighbours as they were
// until the article loads again; send the neighbour's category with it if that ever shows.
function idsInScope(response: ItemResponse, scope: ScopeIds): Set<string> {
    const ids = new Set<string>();

    if (isInScope(response.item, scope))
        ids.add(response.item.id);

    for (const neighbour of [response.newer, response.older]) {
        if (neighbour && (scope.kind === 'all' || (scope.kind === 'feed' && neighbour.feed.id === scope.id)))
            ids.add(neighbour.id);
    }

    return ids;
}

// A message from another tab is checked before it touches the cache: same origin, but still outside this tab's code.
export function isReadChange(value: unknown): value is ReadChange {
    if (typeof value !== 'object' || value === null || !('kind' in value))
        return false;

    if (value.kind === 'reload')
        return true;

    if (!('feeds' in value) || !Array.isArray(value.feeds) || !value.feeds.every(isFeedCount))
        return false;

    if (value.kind === 'marked')
        return 'itemIds' in value && isStringList(value.itemIds) && 'isRead' in value && typeof value.isRead === 'boolean';

    return value.kind === 'scope' && 'scope' in value && isScope(value.scope);
}

function isStringList(value: unknown): value is string[] {
    return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

function isFeedCount(value: unknown): value is FeedItemCount {
    if (typeof value !== 'object' || value === null)
        return false;

    const count = value as Record<string, unknown>;

    return typeof count.feedId === 'string' && (count.categoryId === null || typeof count.categoryId === 'string') && typeof count.items === 'number' && typeof count.unread === 'number';
}

function isScope(value: unknown): value is ScopeIds {
    if (typeof value !== 'object' || value === null || !('kind' in value))
        return false;

    if (value.kind === 'all')
        return true;

    return (value.kind === 'category' || value.kind === 'feed') && 'id' in value && typeof value.id === 'string';
}
