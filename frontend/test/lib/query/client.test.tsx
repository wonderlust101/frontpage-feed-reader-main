// The query cache's rules: which reads are tried again, where a 401 sends the reader, and that no list is read again
// while a write is in flight.

import { withDom } from '../../helpers/dom';
import { focusManager, QueryClientProvider, useQuery, type QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import type { ReactNode } from 'react';
import { apiQuery, RequestError } from '../../../src/lib/api/browser';
import { createQueryClient, holdEndingSession, reloadList } from '../../../src/lib/query/client';
import { CATEGORIES_KEY, ITEMS_KEY, PREFERENCES_KEY, PREFERENCES_ONLY } from '../../../src/lib/query/keys';
import { useListWrite } from '../../../src/lib/hooks/use-list-write';
import { inTurn } from '../../../src/lib/in-turn';
import { stubApi, type ApiStub } from '../../helpers/api';
import { navigations, trackNavigations } from '../../helpers/navigation';

const LIST = { categories: [] };

const READ = { queryKey: CATEGORIES_KEY, queryFn: () => apiQuery<typeof LIST>('/api/categories') };

const UNAVAILABLE = { status: 503, body: { error: { code: 'internal_error', message: '', retryable: true } } };

const SIGNED_OUT = { status: 401, body: { error: { code: 'unauthorized', message: '', retryable: false } } };

withDom();

let api: ApiStub;
let client: QueryClient;

beforeEach(() => {
    api = stubApi();
    client = createQueryClient();
    // The retry rule is under test, not its back-off.
    client.setQueryDefaults(CATEGORIES_KEY, { retryDelay: 0 });
    trackNavigations();
});

afterEach(() => {
    api.restore();
    client.clear();
});

function wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function reads() {
    return api.requests.filter((request) => request.method === 'GET').length;
}

describe('reads that fail', () => {
    test('a read that can pass is tried twice more, then gives up', async () => {
        api.answer('GET', '/api/categories', UNAVAILABLE, UNAVAILABLE, UNAVAILABLE);

        await client.fetchQuery(READ).catch(() => null);

        expect(reads()).toBe(3);
    });

    test('a read that cannot pass is not tried again', async () => {
        api.answer('GET', '/api/categories', { status: 404, body: { error: { code: 'not_found', message: '', retryable: false } } });

        await client.fetchQuery(READ).catch(() => null);

        expect(reads()).toBe(1);
    });

    test('a read that got no answer in time is not tried again: the reader has waited long enough to be told', async () => {
        const timeout = spyOn(AbortSignal, 'timeout').mockImplementation(() => AbortSignal.abort());

        api.answer('GET', '/api/categories', { body: LIST }, { body: LIST }, { body: LIST });

        try {
            const error = await client.fetchQuery(READ).catch((caught: unknown) => caught);

            // Still one that Try Again can put right.
            expect(error instanceof RequestError && error.failure.retryable).toBe(true);
            expect(reads()).toBe(1);
        } finally {
            timeout.mockRestore();
        }
    });

    test('a dropped connection is tried twice more', async () => {
        api.answer('GET', '/api/categories', { networkError: true }, { networkError: true }, { body: LIST });

        expect(await client.fetchQuery(READ)).toEqual(LIST);
        expect(reads()).toBe(3);
    });

    test('an offline read fails at once', async () => {
        const online = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');

        Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
        api.answer('GET', '/api/categories', { networkError: true }, { networkError: true }, { networkError: true });

        try {
            const error = await client.fetchQuery(READ).catch((caught: unknown) => caught);

            expect(error instanceof RequestError && error.failure).toEqual({ status: 0, retryable: true, offline: true });
            expect(reads()).toBe(1);
        } finally {
            delete (navigator as { onLine?: boolean }).onLine;

            if (online)
                Object.defineProperty(Navigator.prototype, 'onLine', online);
        }
    });

    test('a 401 ends the session, back to this page as a guest', async () => {
        api.answer('GET', '/api/categories', SIGNED_OUT);

        await client.fetchQuery(READ).catch(() => null);

        expect(navigations).toEqual(['/signed-out?next=%2Fall']);
    });

    test('held, a 401 leaves the reader where they are; put back, it ends the session again', async () => {
        api.answer('GET', '/api/categories', SIGNED_OUT, SIGNED_OUT);

        const putBack = holdEndingSession(client);
        const error = await client.fetchQuery(READ).catch((caught: unknown) => caught);

        expect(error instanceof RequestError && error.failure.status).toBe(401);
        expect(navigations).toEqual([]);

        putBack();
        await client.fetchQuery(READ).catch(() => null);
        expect(navigations).toEqual(['/signed-out?next=%2Fall']);
    });

    // A reader who leaves while a delete hangs can come back and try again.
    test('held twice, a 401 ends the session only once both are put back', async () => {
        api.answer('GET', '/api/categories', SIGNED_OUT, SIGNED_OUT, SIGNED_OUT);

        const putBackFirst = holdEndingSession(client);
        const putBackSecond = holdEndingSession(client);

        putBackFirst();
        // A second call must not take the other hold away.
        putBackFirst();
        await client.fetchQuery(READ).catch(() => null);
        expect(navigations).toEqual([]);

        putBackSecond();
        await client.fetchQuery(READ).catch(() => null);
        expect(navigations).toEqual(['/signed-out?next=%2Fall']);
    });

    test('one delete that worked keeps the rule off, whatever another does later', async () => {
        api.answer('GET', '/api/categories', SIGNED_OUT);

        const putBackFailed = holdEndingSession(client);

        // The one that worked is never put back.
        holdEndingSession(client);
        putBackFailed();
        await client.fetchQuery(READ).catch(() => null);

        expect(navigations).toEqual([]);
    });
});

describe('no read during a write', () => {
    test('a return to the tab waits for a write in flight', async () => {
        api.answer('PATCH', '/api/categories/design', { held: true, body: {} });
        api.answer('GET', '/api/categories', { body: LIST });
        client.setQueryData(CATEGORIES_KEY, LIST);

        const { result } = renderHook(() => ({ list: useQuery(READ), send: useListWrite([CATEGORIES_KEY]) }), { wrapper });

        // Older than 30 seconds now, so a return to the tab would read it again.
        act(() => void client.setQueryData(CATEGORIES_KEY, LIST, { updatedAt: Date.now() - 31_000 }));
        act(() => void result.current.send('PATCH', '/api/categories/design', {}));
        await waitFor(() => expect(client.isMutating()).toBe(1));
        await act(async () => {
            returnToTab();
            await settle();
        });
        expect(reads()).toBe(0);

        await act(async () => api.release());
        await waitFor(() => expect(client.isMutating()).toBe(0));
        act(() => returnToTab());

        await waitFor(() => expect(reads()).toBe(1));
    });

    test('a reload asked for during a write waits for it, and is not lost to what the write puts in the list', async () => {
        api.answer('PATCH', '/api/categories/design', { held: true, body: {} });
        api.answer('GET', '/api/categories', { body: LIST });
        client.setQueryData(CATEGORIES_KEY, LIST);

        const { result } = renderHook(() => ({ list: useQuery(READ), send: useListWrite([CATEGORIES_KEY]) }), { wrapper });

        act(() => void result.current.send('PATCH', '/api/categories/design', {}));
        await waitFor(() => expect(client.isMutating()).toBe(1));
        await act(async () => reloadList(client, CATEGORIES_KEY));

        expect(reads()).toBe(0);

        // As every write does with its answer: the list counts as fresh from then on.
        act(() => void client.setQueryData(CATEGORIES_KEY, { ...LIST }));
        await act(async () => {
            api.release();
            await settle();
        });

        await waitFor(() => expect(reads()).toBe(1));
        await act(async () => settle());
        expect(reads()).toBe(1);
    });

    test('a read that a write cancels is made again once the writes have ended', async () => {
        api.answer('GET', '/api/categories', { held: true, body: LIST }, { body: LIST });
        api.answer('PATCH', '/api/categories/design', { body: {} }, { held: true, body: {} });
        client.setQueryData(CATEGORIES_KEY, LIST);

        const { result } = renderHook(() => ({ list: useQuery(READ), send: useListWrite([CATEGORIES_KEY]) }), { wrapper });

        act(() => void reloadList(client, CATEGORIES_KEY));
        await waitFor(() => expect(reads()).toBe(1));
        await act(async () => {
            void result.current.send('PATCH', '/api/categories/design', {});
            void result.current.send('PATCH', '/api/categories/design', {});
            await settle();
        });
        expect(reads()).toBe(1);

        await act(async () => {
            api.release();
            await settle();
        });
        await waitFor(() => expect(reads()).toBe(2));
        await act(async () => settle());
        expect(reads()).toBe(2);
    });

    test('a write with no read on its way asks for none', async () => {
        api.answer('PATCH', '/api/categories/design', { body: {} });
        client.setQueryData(CATEGORIES_KEY, LIST);

        const { result } = renderHook(() => ({ list: useQuery(READ), send: useListWrite([CATEGORIES_KEY]) }), { wrapper });

        await act(async () => void (await result.current.send('PATCH', '/api/categories/design', {})));
        await act(async () => settle());
        expect(reads()).toBe(0);
    });

    // The article lists never read again on a return to the tab, so one held back would stay as it was.
    test('an article list held back is read once the last of the writes that wait for each other has ended', async () => {
        const LISTS = { queryKey: [...ITEMS_KEY, 'all'], queryFn: () => apiQuery('/api/items'), staleTime: Infinity, refetchOnWindowFocus: false };

        api.answer('PATCH', '/api/categories/design', { held: true, body: {} }, { held: true, body: {} });
        api.answer('GET', '/api/items', { body: { pages: [] } });
        client.setQueryData(LISTS.queryKey, { pages: [] });

        const { result } = renderHook(() => ({ list: useQuery(LISTS), send: useListWrite([CATEGORIES_KEY]) }), { wrapper });
        const write = () => inTurn('test', () => result.current.send('PATCH', '/api/categories/design', {}));

        act(() => {
            void write();
            void write();
        });
        await waitFor(() => expect(client.isMutating()).toBe(1));
        // Asked for twice: read once.
        await act(async () => void (await Promise.all([reloadList(client, ITEMS_KEY), reloadList(client, ITEMS_KEY)])));
        await act(async () => {
            api.releaseNext();
            await settle();
        });
        expect(reads()).toBe(0);

        await act(async () => {
            api.releaseNext();
            await settle();
        });
        await waitFor(() => expect(reads()).toBe(1));
        await act(async () => settle());
        expect(reads()).toBe(1);
        expect(client.getQueryState(LISTS.queryKey)?.isInvalidated).toBe(false);
    });

    // Following a feed on Discover also closes the tip there, and its new category must still be read.
    test('a write of the preferences alone holds back only their own reload', async () => {
        api.answer('PATCH', '/api/preferences', { held: true, body: {} });
        api.answer('GET', '/api/categories', { body: LIST });
        client.setQueryData(CATEGORIES_KEY, LIST);
        client.setQueryData(PREFERENCES_KEY, {});

        const { result } = renderHook(() => ({ list: useQuery(READ), send: useListWrite(PREFERENCES_ONLY) }), { wrapper });

        act(() => void result.current.send('PATCH', '/api/preferences', {}));
        await waitFor(() => expect(client.isMutating()).toBe(1));
        await act(async () => reloadList(client, PREFERENCES_KEY));
        await act(async () => reloadList(client, CATEGORIES_KEY));

        expect(reads()).toBe(1);
        expect(client.getQueryState(PREFERENCES_KEY)?.isInvalidated).toBeTrue();
        await act(async () => api.release());
    });
});

// A read starts a moment after the event that asks for it.
function settle() {
    return new Promise((resolve) => setTimeout(resolve, 20));
}

function returnToTab() {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
}
