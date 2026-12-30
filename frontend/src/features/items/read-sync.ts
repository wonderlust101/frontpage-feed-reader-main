// A read change as the reader's other tabs hear it (ids and scopes, never content), and how any tab lays one, its own
// or another's, over its cached lists and articles.

import type { FeedItemCount, ItemListResponse, ItemResponse, ItemSummary } from '@frontpage/shared';
import type { InfiniteData, QueryClient, QueryKey } from '@tanstack/react-query';
import { ITEM_KEY, ITEMS_KEY, itemsKey, NEW_ITEMS_KEY } from '@/lib/query/keys';
import type { ScopeIds } from './items-query';
import { isInScope, withItemRead, withReadMarks, withScopeRead, type ListData } from './read-state';

// `feeds`: the server's counts for the feeds it changed. `asOf`: it marked what it had by then. `reload`: what changed can't be told (an Undo of mark all).
export type ReadChange =
    | { kind: 'marked'; itemIds: string[]; isRead: boolean; feeds: FeedItemCount[] }
    | { kind: 'scope'; scope: ScopeIds; feeds: FeedItemCount[]; asOf?: string }
    | { kind: 'reload' };

export function markCachedItems(client: QueryClient, itemIds: Iterable<string>, isRead: boolean): void {
    const ids = new Set(itemIds);

    nowAndOnceLoaded(client, () => changeCached<ListData>(client, ITEMS_KEY, (data) => withReadMarks(data, ids, isRead)));
    // New articles read elsewhere aren't news.
    changeCached<ItemListResponse>(client, NEW_ITEMS_KEY, (page) => withReadMarks({ pages: [page], pageParams: [null] }, ids, isRead).pages[0] ?? page);
    changeCached<ItemResponse>(client, ITEM_KEY, (response) => withItemRead(response, ids, isRead));
}

// Writing to a query makes it count as fresh. So one where nothing changes is left alone, and one marked out of date
// stays so, to be read again when it next shows.
function changeCached<T>(client: QueryClient, queryKey: QueryKey, change: (data: T) => T): void {
    for (const [key, data] of client.getQueriesData<T>({ queryKey })) {
        const changed = data && change(data);

        if (!changed || changed === data)
            continue;

        const isOutOfDate = client.getQueryState(key)?.isInvalidated;

        client.setQueryData(key, changed);

        if (isOutOfDate)
            void client.invalidateQueries({ queryKey: key, exact: true, refetchType: 'none' });
    }
}

// The article's read state in a cached list or page; undefined when none holds it.
export function cachedIsRead(client: QueryClient, itemId: string): boolean | undefined {
    const opened = client.getQueriesData<ItemResponse>({ queryKey: ITEM_KEY }).map(([, response]) => response?.item);
    const listed = client.getQueriesData<ListData>({ queryKey: ITEMS_KEY }).flatMap(([, data]) => data?.pages.flatMap((page) => page.items) ?? []);

    return [...opened, ...listed].find((item) => item?.id === itemId)?.isRead;
}

// When the server read this list. The one on screen counts, if this one is: the other side of its Unread filter may still be
// cached, read at another time.
export function firstPageAsOf(client: QueryClient, scope: ScopeIds): string | undefined {
    const cache = client.getQueryCache();
    const key = { queryKey: itemsKey(scope) };
    const asOfs = [...cache.findAll({ ...key, type: 'active' }), ...cache.findAll(key)]
        .map((query) => (query.state.data as InfiniteData<ItemListResponse> | undefined)?.pages[0]?.asOf);

    return asOfs.find((asOf) => asOf !== undefined);
}

// `asOf`: the server marks only what it had by then, so an article that came later stays unread on a page still loading.
// Returns the articles that were unread until now, which a page still loading adds to: what a refused mark puts back.
export function markCachedScope(client: QueryClient, scope: ScopeIds, asOf?: string): Set<string> {
    const wereUnread = new Set<string>();
    const note = (item: { id: string; isRead: boolean } | null) => void (item && !item.isRead && wereUnread.add(item.id));

    nowAndOnceLoaded(client, () => changeCached<ListData>(client, ITEMS_KEY, (data) => {
        const changed = withScopeRead(data, scope, asOf);

        // Only the rows that change are new objects.
        data.pages.forEach((page, at) => page.items.forEach((item, row) => changed.pages[at]?.items[row] !== item && note(item)));

        return changed;
    }));
    changeCached<ItemResponse>(client, ITEM_KEY, (response) => {
        const ids = idsInScope(response, scope);

        [response.item, response.newer, response.older].forEach((item) => item && ids.has(item.id) && note(item));

        return withItemRead(response, ids, true);
    });

    return wereUnread;
}

// A page or a reload on its way lands on a copy of the list from before the change, so the change is laid over it again,
// before anything is drawn. Changes made meanwhile follow in the order they were made.
function nowAndOnceLoaded(client: QueryClient, change: () => void): void {
    change();

    for (const { promise } of client.getQueryCache().findAll({ queryKey: ITEMS_KEY, fetchStatus: 'fetching' }))
        promise?.then(change, () => {});
}

// The new articles of a list the server has marked: those it had by `asOf` are news no more. Only once it answers, since
// marking the list on screen leaves the ones that came after it.
export function markCachedLooks(client: QueryClient, scope: ScopeIds, asOf: string): void {
    const isMarked = (item: ItemSummary) => isInScope(item, scope) && Date.parse(item.firstSeenAt) < Date.parse(asOf);

    client.setQueriesData<ItemListResponse>(
        { queryKey: NEW_ITEMS_KEY },
        (look) => look && { ...look, items: look.items.map((item) => (isMarked(item) ? { ...item, isRead: true } : item)) },
    );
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

    return value.kind === 'scope' && 'scope' in value && isScope(value.scope) && (!('asOf' in value) || typeof value.asOf === 'string');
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
