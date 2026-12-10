// A read change as the reader's other tabs hear it (ids and scopes, never content), and how any tab lays one, its own
// or another's, over its cached lists and articles.

import type { FeedItemCount, ItemListResponse, ItemResponse } from '@frontpage/shared';
import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import { ITEM_KEY, ITEMS_KEY } from '@/lib/query/keys';
import type { ItemScope } from './items-query';
import { isInScope, withItemRead, withReadMarks, withScopeRead } from './read-state';

// `feeds`: the server's counts for the feeds it changed. `reload`: what changed can't be told (an Undo of mark all).
export type ReadChange =
    | { kind: 'marked'; itemIds: string[]; isRead: boolean; feeds: FeedItemCount[] }
    | { kind: 'scope'; scope: ItemScope; feeds: FeedItemCount[] }
    | { kind: 'reload' };

type ListData = InfiniteData<ItemListResponse, string | null>;

export function markCachedItems(client: QueryClient, itemIds: Iterable<string>, isRead: boolean): void {
    const ids = new Set(itemIds);

    client.setQueriesData<ListData>({ queryKey: ITEMS_KEY }, (data) => data && withReadMarks(data, ids, isRead));
    client.setQueriesData<ItemResponse>({ queryKey: ITEM_KEY }, (response) => response && withItemRead(response, ids, isRead));
}

export function markCachedScope(client: QueryClient, scope: ItemScope): void {
    client.setQueriesData<ListData>({ queryKey: ITEMS_KEY }, (data) => data && withScopeRead(data, scope));
    client.setQueriesData<ItemResponse>({ queryKey: ITEM_KEY }, (response) => response && withItemRead(response, idsInScope(response, scope), true));
}

// shortcut: a neighbour carries its feed but not its category, so a category's mark-all leaves neighbours as they were
// until the article loads again; send the neighbour's category with it if that ever shows.
function idsInScope(response: ItemResponse, scope: ItemScope): Set<string> {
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

function isScope(value: unknown): value is ItemScope {
    if (typeof value !== 'object' || value === null || !('kind' in value))
        return false;

    if (value.kind === 'all')
        return true;

    return (value.kind === 'category' || value.kind === 'feed') && 'id' in value && typeof value.id === 'string';
}
