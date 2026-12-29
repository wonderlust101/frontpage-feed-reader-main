// A read change is laid over every cached list, one still loading included; one from another tab is checked first.

import type { ItemListResponse, ItemSummary } from '@frontpage/shared';
import { InfiniteQueryObserver, QueryClient, type InfiniteData } from '@tanstack/react-query';
import { describe, expect, test } from 'bun:test';
import { isReadChange, markCachedItems, markCachedScope } from '../../../src/features/items/read-sync';
import { itemsKey } from '../../../src/lib/query/keys';

const FEED = { feedId: 'f1', categoryId: null, items: 3, unread: 1 };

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

// TanStack lays a page that lands over the list as it was when the page was asked for.
describe('a change made while the list is loading', () => {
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
