// The article list's query: its cache key, and that it keeps still (no reads on focus, reconnect or remount).

import type { ItemListResponse, ItemResponse, ItemSummary } from '@frontpage/shared';
import { focusManager, onlineManager, QueryClientProvider, useInfiniteQuery, useQuery, type QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { itemQuery, itemsKey, itemsQuery, newItemsQuery } from '../../../src/features/items/items-query';
import { apiQuery, RequestError } from '../../../src/lib/api/browser';
import { createQueryClient, reloadList } from '../../../src/lib/query/client';
import { ITEMS_KEY } from '../../../src/lib/query/keys';
import { stubApi, type ApiStub } from '../../helpers/api';
import { withDom } from '../../helpers/dom';

withDom();

let api: ApiStub;
let client: QueryClient;

beforeEach(() => {
    api = stubApi();
    client = createQueryClient();
});

afterEach(() => {
    focusManager.setFocused(undefined);
    onlineManager.setOnline(true);
    api.restore();
    client.clear();
});

function wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

// The managers are driven directly: a DOM event wouldn't change their state (they listen on window, and `online` while
// already online notifies nobody).
async function comeBackAndGoOnline() {
    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));
    act(() => onlineManager.setOnline(false));
    act(() => onlineManager.setOnline(true));
    await settle();
}

async function settle() {
    await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));
}

// Offline while `run` runs, for apiRequest (navigator.onLine) and for the queries, which could wait for the connection.
async function whileOffline(run: () => Promise<void>) {
    const online = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');

    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    onlineManager.setOnline(false);

    try {
        await run();
    } finally {
        delete (navigator as { onLine?: boolean }).onLine;

        if (online)
            Object.defineProperty(Navigator.prototype, 'onLine', online);
    }
}

function item(id: string): ItemSummary {
    return { id, title: id } as ItemSummary;
}

function page(ids: string[], nextCursor: string | null = null): ItemListResponse {
    return { items: ids.map(item), nextCursor, asOf: '2026-12-01T00:00:00.000Z', hasPictures: null };
}

describe('itemsKey', () => {
    test('is under the items prefix, one per scope', () => {
        expect(itemsKey({ kind: 'all' })).toEqual(['items', 'all']);
        expect(itemsKey({ kind: 'feed', id: 'f1' })).toEqual(['items', 'feed', 'f1']);
    });
});

describe('itemsQuery', () => {
    test('select keeps one copy of an article that appears on two pages', () => {
        const first = Array.from({ length: 30 }, (_, index) => `i${index + 1}`);
        const second = Array.from({ length: 30 }, (_, index) => `i${index + 30}`);
        const options = itemsQuery({ kind: 'all' }, null);
        const items = options.select?.({ pages: [page(first), page(second)], pageParams: [null, 'c'] }) ?? [];

        expect(items).toHaveLength(59);
        expect(items.map((entry) => entry.id)).toEqual([...first, ...second.slice(1)]);
    });

    test("the list doesn't re-read on focus, reconnect or remount", async () => {
        const options = itemsQuery({ kind: 'all' }, { ...page(['a']), asOf: '1970-01-01T00:00:00.000Z' });
        const first = renderHook(() => useInfiniteQuery(options), { wrapper });

        expect(first.result.current.data).toHaveLength(1);

        await comeBackAndGoOnline();
        first.unmount();
        renderHook(() => useInfiniteQuery(options), { wrapper });
        await settle();

        expect(api.requests).toHaveLength(0);
    });

    describe('control: the same stale list with the app defaults', () => {
        function renderWithDefaults() {
            const { queryKey, initialData, initialDataUpdatedAt } = itemsQuery({ kind: 'all' }, { ...page(['a']), asOf: '1970-01-01T00:00:00.000Z' });

            api.answer('GET', '/api/items', { body: page(['a']) });
            renderHook(
                () => useInfiniteQuery({
                    queryKey, initialData, initialDataUpdatedAt, refetchOnMount: false, initialPageParam: null as string | null, getNextPageParam: () => null,
                    queryFn: () => apiQuery<ItemListResponse>('/api/items'),
                }),
                { wrapper },
            );
        }

        test('re-reads on focus', async () => {
            renderWithDefaults();
            act(() => focusManager.setFocused(false));
            act(() => focusManager.setFocused(true));

            await waitFor(() => expect(api.requests).toHaveLength(1));
            await settle();
        });

        test('re-reads on reconnect', async () => {
            renderWithDefaults();
            act(() => onlineManager.setOnline(false));
            act(() => onlineManager.setOnline(true));

            await waitFor(() => expect(api.requests).toHaveLength(1));
            await settle();
        });
    });

    test('an offline first read fails at once instead of waiting', async () => {
        api.answer('GET', '/api/items', { networkError: true });

        await whileOffline(async () => {
            const { result } = renderHook(() => useInfiniteQuery(itemsQuery({ kind: 'all' }, null)), { wrapper });

            await waitFor(() => expect(result.current.isError).toBe(true));
            expect(result.current.error instanceof RequestError && result.current.error.failure.offline).toBe(true);
        });
    });

    test('offline, Load more fails after one request', async () => {
        api.answer('GET', '/api/items', { networkError: true }, { networkError: true }, { networkError: true });

        await whileOffline(async () => {
            const { result } = renderHook(() => useInfiniteQuery(itemsQuery({ kind: 'all' }, page(['a'], 'c1'))), { wrapper });
            const next = await act(() => result.current.fetchNextPage());

            expect(next.isFetchNextPageError).toBe(true);
            expect(api.requests).toHaveLength(1);
        });
    });
});

describe('itemQuery', () => {
    test('is under its own prefix, apart from the lists, one per scope and article', () => {
        expect([...itemQuery({ kind: 'all' }, 'a1').queryKey]).toEqual(['item', 'all', null, 'a1']);
        expect([...itemQuery({ kind: 'category', id: 'design' }, 'a1').queryKey]).toEqual(['item', 'category', 'design', 'a1']);
    });

    test('reads the article in its list', async () => {
        const answer = { item: { id: 'a1' }, newer: null, older: null } as unknown as ItemResponse;

        api.answer('GET', '/api/items/a1', { body: answer });

        const { result } = renderHook(() => useQuery(itemQuery({ kind: 'feed', id: 'f1' }, 'a1')), { wrapper });

        await waitFor(() => expect(result.current.data).toEqual(answer));
        expect(api.requests[0]?.path).toBe('/api/items/a1');
        expect(api.queries).toEqual(['feed=f1']);
    });

    test('an offline read fails at once instead of waiting', async () => {
        api.answer('GET', '/api/items/a1', { networkError: true });

        await whileOffline(async () => {
            const { result } = renderHook(() => useQuery(itemQuery({ kind: 'all' }, 'a1')), { wrapper });

            await waitFor(() => expect(result.current.isError).toBe(true));
        });
    });

    test('reloading the lists reloads cached articles too, so renames and unsubscribes reach them', async () => {
        const key = itemQuery({ kind: 'all' }, 'a1').queryKey;

        client.setQueryData(key, { item: { id: 'a1' }, newer: null, older: null } as unknown as ItemResponse);
        await reloadList(client, ITEMS_KEY);

        expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    });

    test('a copy marked old while nobody showed it is read again when shown, and drawn meanwhile', async () => {
        const scope = { kind: 'all' } as const;
        const old = { item: { id: 'a1', title: 'Old' }, newer: null, older: null } as unknown as ItemResponse;
        const fresh = { item: { id: 'a1', title: 'Renamed' }, newer: null, older: null } as unknown as ItemResponse;

        client.setQueryData(itemQuery(scope, 'a1').queryKey, old);
        await reloadList(client, ITEMS_KEY);
        api.answer('GET', '/api/items/a1', { body: fresh });

        const { result } = renderHook(() => useQuery(itemQuery(scope, 'a1')), { wrapper });

        expect(result.current.data).toEqual(old);
        await waitFor(() => expect(result.current.data).toEqual(fresh));
        expect(api.requests).toHaveLength(1);
    });

    test('a copy nobody marked old is drawn without a read, on return and reconnect too', async () => {
        const scope = { kind: 'all' } as const;
        const cached = { item: { id: 'a1' }, newer: null, older: null } as unknown as ItemResponse;

        client.setQueryData(itemQuery(scope, 'a1').queryKey, cached, { updatedAt: 1 });

        const { result } = renderHook(() => useQuery(itemQuery(scope, 'a1')), { wrapper });

        await comeBackAndGoOnline();
        expect(result.current.data).toEqual(cached);
        expect(api.requests).toHaveLength(0);
    });
});

describe('newItemsQuery', () => {
    const scope = { kind: 'category', id: 'design' } as const;

    test('its key is not a list\'s, and changes with the total', () => {
        const { queryKey } = newItemsQuery(scope, true, 237);

        // Code that walks every cached list (marks, mark all) matches ITEMS_KEY: it must never meet the look.
        expect(queryKey[0]).not.toBe(ITEMS_KEY[0]);
        expect(queryKey).not.toEqual(newItemsQuery(scope, true, 238).queryKey);
        expect(queryKey).not.toEqual(newItemsQuery(scope, false, 237).queryKey);
    });

    test('reads the list\'s first page once for a total, and never again on its own', async () => {
        api.answer('GET', '/api/items', { body: { items: [], nextCursor: null, asOf: '2026-12-27T14:00:00.000Z', hasPictures: null } });

        const { result, unmount } = renderHook(() => useQuery(newItemsQuery(scope, true, 237)), { wrapper });

        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        await comeBackAndGoOnline();
        unmount();
        renderHook(() => useQuery(newItemsQuery(scope, true, 237)), { wrapper });
        await settle();

        expect(api.requests).toHaveLength(1);
        expect(api.queries).toEqual(['category=design&unread=true&limit=100']);
    });
});
