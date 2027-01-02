// A read change is laid over every cached list, one still loading included; one from another tab is checked first.

import type { ItemListResponse, ItemResponse, ItemSummary } from '@frontpage/shared';
import { InfiniteQueryObserver, QueryClient, type InfiniteData } from '@tanstack/react-query';
import { describe, expect, test } from 'bun:test';
import { cachedIsRead, isReadChange, markCachedItems, markCachedScope, renewUnreadLists, withCachedReads } from '../../../src/features/items/read-sync';
import { itemKey, itemsKey } from '../../../src/lib/query/keys';

const FEED = { feedId: 'f1', categoryId: null, items: 3, unread: 1 };

describe('renewUnreadLists', () => {
    const lists = (...ids: [string, boolean][]) => ({ pages: [page(ids.map(([id, isRead]) => ({ ...article(id), isRead })), null)], pageParams: [null] });

    function idsIn(client: QueryClient, key: readonly unknown[]) {
        return client.getQueryData<InfiniteData<ItemListResponse>>(key)?.pages[0]?.items.map((item) => item.id);
    }

    test('takes what was read out of every filtered list, and marks each out of date', () => {
        const client = new QueryClient();
        const [filtered, full, allRead] = [itemsKey(EVERYTHING, true), itemsKey(EVERYTHING), itemsKey({ kind: 'feed', id: 'f1' }, true)];

        client.setQueryData(filtered, lists(['a', true], ['b', false]));
        client.setQueryData(full, lists(['a', true], ['b', false]));
        client.setQueryData(allRead, lists(['a', true]));
        renewUnreadLists(client);

        // An empty list would say that everything is read, which the server may know better.
        expect([filtered, full, allRead].map((key) => idsIn(client, key))).toEqual([['b'], ['a', 'b'], ['a']]);
        expect([filtered, full, allRead].map((key) => client.getQueryState(key)?.isInvalidated)).toEqual([true, false, true]);
    });
});

describe('withCachedReads', () => {
    test('a list that is out of date doesn’t count: the server’s read is newer', () => {
        const client = new QueryClient();
        const response = { item: { ...article('a'), isRead: false }, newer: null, older: null } as unknown as ItemResponse;

        client.setQueryData(itemsKey(EVERYTHING), { pages: [page([{ ...article('a'), isRead: true }], null)], pageParams: [null] });
        expect(withCachedReads(client, response).item.isRead).toBe(true);

        void client.invalidateQueries({ queryKey: itemsKey(EVERYTHING) });
        expect(withCachedReads(client, response).item.isRead).toBe(false);
    });
});

describe('isReadChange', () => {
    test('takes the three kinds the app sends', () => {
        expect(isReadChange({ kind: 'marked', itemIds: ['a'], isRead: true, feeds: [FEED] })).toBe(true);
        expect(isReadChange({ kind: 'scope', scope: { kind: 'category', id: 'c1' }, feeds: [] })).toBe(true);
        expect(isReadChange({ kind: 'scope', scope: { kind: 'all' }, feeds: [FEED] })).toBe(true);
        expect(isReadChange({ kind: 'scope', scope: { kind: 'all' }, feeds: [], asOf: '2026-12-27T14:00:00.000Z' })).toBe(true);
        expect(isReadChange({ kind: 'reload' })).toBe(true);
    });

    test('refuses anything else', () => {
        expect(isReadChange(null)).toBe(false);
        expect(isReadChange('marked')).toBe(false);
        expect(isReadChange({ kind: 'deleted' })).toBe(false);
        expect(isReadChange({ kind: 'marked', itemIds: [1], isRead: true, feeds: [] })).toBe(false);
        expect(isReadChange({ kind: 'marked', itemIds: ['a'], isRead: 'yes', feeds: [] })).toBe(false);
        expect(isReadChange({ kind: 'marked', itemIds: ['a'], isRead: true })).toBe(false);
        expect(isReadChange({ kind: 'marked', itemIds: ['a'], isRead: true, feeds: [{ feedId: 'f1' }] })).toBe(false);
        expect(isReadChange({ kind: 'scope', scope: { kind: 'feed' }, feeds: [] })).toBe(false);
        expect(isReadChange({ kind: 'scope', scope: { kind: 'all' }, feeds: [], asOf: 5 })).toBe(false);
    });
});

const AS_OF = '2026-12-27T14:00:00.000Z';
const EVERYTHING = { kind: 'all' } as const;

function article(id: string, firstSeenAt = '2026-12-27T13:00:00.000Z'): ItemSummary {
    return {
        id,
        shortId: id,
        feed: { id: 'f1', title: 'CSS-Tricks', slug: 'f1', iconUrl: null, categoryId: null, health: 'active', language: null },
        title: id,
        url: null,
        author: null,
        summary: '',
        imageUrl: null,
        publishedAt: null,
        sortAt: firstSeenAt,
        firstSeenAt,
        hasFullContent: true,
        isLinkOnly: false,
        discussionUrl: null,
        isRead: false,
    };
}

const page = (items: ItemSummary[], nextCursor: string | null): ItemListResponse => ({ items, nextCursor, asOf: AS_OF, hasPictures: null });

// Writing to a query makes it count as fresh, so Back would show a list a write has marked out of date as it was.
describe('a list marked out of date', () => {
    const LONG_AGO = Date.parse(AS_OF);

    function cached() {
        const client = new QueryClient();
        const lists = { holds: itemsKey(EVERYTHING), other: itemsKey({ kind: 'feed', id: 'f2' }), article: itemKey(EVERYTHING, 'a') };

        client.setQueryData(lists.holds, { pages: [page([article('a')], null)], pageParams: [null] }, { updatedAt: LONG_AGO });
        client.setQueryData(lists.other, { pages: [page([article('z')], null)], pageParams: [null] }, { updatedAt: LONG_AGO });
        client.setQueryData(lists.article, { item: article('a'), newer: null, older: null }, { updatedAt: LONG_AGO });

        return { client, lists, state: (name: keyof typeof lists) => client.getQueryState(lists[name])! };
    }

    test('stays so when an article is marked, on it or elsewhere', async () => {
        const { client, state } = cached();

        await client.invalidateQueries();
        markCachedItems(client, ['a'], true);

        expect(cachedIsRead(client, 'a')).toBe(true);
        expect([state('holds'), state('other'), state('article')].map(({ isInvalidated }) => isInvalidated)).toEqual([true, true, true]);
    });

    test('stays so when a whole list is marked', async () => {
        const { client, state } = cached();

        await client.invalidateQueries();
        markCachedScope(client, EVERYTHING);

        expect(cachedIsRead(client, 'a')).toBe(true);
        expect([state('holds'), state('other'), state('article')].map(({ isInvalidated }) => isInvalidated)).toEqual([true, true, true]);
    });

    // Its age is what Back goes by: renewed where the reader has just been, so they keep their place there.
    test('grows younger only where the article is', () => {
        const { client, state } = cached();

        markCachedItems(client, ['a'], true);

        expect(state('holds').dataUpdatedAt).toBeGreaterThan(LONG_AGO);
        expect(state('other').dataUpdatedAt).toBe(LONG_AGO);
    });
});

// TanStack lays a page that lands over the list as it was when the page was asked for.
describe('a change made while the list is loading', () => {
    // A list with articles a and b, whose next read waits until `land` answers it.
    function openList() {
        const client = new QueryClient();
        const queryKey = itemsKey(EVERYTHING);
        let land: (answer: ItemListResponse) => void = () => {};
        const observer = new InfiniteQueryObserver(client, {
            queryKey,
            queryFn: () => new Promise<ItemListResponse>((resolve) => {
                land = resolve;
            }),
            initialPageParam: null as string | null,
            getNextPageParam: (last: ItemListResponse) => last.nextCursor,
            initialData: { pages: [page([article('a'), article('b')], 'more')], pageParams: [null] },
            staleTime: Infinity,
        });

        return {
            client,
            next: () => observer.fetchNextPage(),
            reload: () => observer.refetch(),
            land: (answer: ItemListResponse) => land(answer),
            read: () => {
                const { pages } = client.getQueryData<InfiniteData<ItemListResponse>>(queryKey)!;

                return pages.flatMap(({ items }) => items.filter((item) => item.isRead).map((item) => item.id));
            },
        };
    }

    test('an article marked read stays read when the next page lands', async () => {
        const list = openList();
        const landed = list.next();

        markCachedItems(list.client, ['a'], true);
        list.land(page([article('c')], null));
        await landed;

        expect(list.read()).toEqual(['a']);
    });

    test('marked read and then unread again, it ends unread', async () => {
        const list = openList();
        const landed = list.next();

        markCachedItems(list.client, ['a', 'b'], true);
        markCachedItems(list.client, ['a'], false);
        list.land(page([article('c')], null));
        await landed;

        expect(list.read()).toEqual(['b']);
    });

    test('a whole list marked read stays so, and the page that lands joins it, but for what arrived after', async () => {
        const list = openList();
        const landed = list.next();

        markCachedScope(list.client, EVERYTHING, AS_OF);
        list.land(page([article('c'), article('late', '2026-12-27T14:00:01.000Z')], null));
        await landed;

        expect(list.read()).toEqual(['a', 'b', 'c']);
    });

    test('a reload that was answered before the change doesn’t undo it', async () => {
        const list = openList();
        const landed = list.reload();

        markCachedItems(list.client, ['b'], true);
        list.land(page([article('a'), article('b')], null));
        await landed;

        expect(list.read()).toEqual(['b']);
    });
});
