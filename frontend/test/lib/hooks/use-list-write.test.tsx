// Every list write: it stops an older read from landing, counts as in flight, and answers failures as data.

import { withDom } from '../../helpers/dom';
import { QueryClientProvider, useQuery, type QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import type { ReactNode } from 'react';
import { apiQuery, type RequestResult } from '../../../src/lib/api/browser';
import { createQueryClient } from '../../../src/lib/query/client';
import { CATEGORIES_KEY } from '../../../src/lib/query/keys';
import { useListWrite, writeKey } from '../../../src/lib/hooks/use-list-write';
import { stubApi, type ApiStub } from '../../helpers/api';
import { navigations, trackNavigations } from '../../helpers/navigation';

const READ = { queryKey: CATEGORIES_KEY, queryFn: () => apiQuery<{ name: string }>('/api/categories') };

withDom();

let api: ApiStub;
let client: QueryClient;

beforeEach(() => {
    api = stubApi();
    client = createQueryClient();
    trackNavigations();
});

afterEach(() => {
    api.restore();
    client.clear();
});

function wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function renderWrite() {
    return renderHook(() => ({ list: useQuery(READ), send: useListWrite([CATEGORIES_KEY]) }), { wrapper });
}

// The mutation's observer hears that it settled on the next tick; waiting for that tick inside act keeps its update there.
async function settled<T>(write: () => Promise<T>): Promise<T> {
    let answer: T | undefined;

    await act(async () => {
        answer = await write();
        await new Promise((resolve) => setTimeout(resolve, 0));
    });

    return answer as T;
}

describe('useListWrite', () => {
    test("a read of its list that is on its way never lands over the write's change", async () => {
        api.answer('GET', '/api/categories', { held: true, body: { name: 'from an old read' } }, { held: true, body: { name: 'read after it' } });
        api.answer('PATCH', '/api/categories/design', { body: {} });
        client.setQueryData(CATEGORIES_KEY, { name: 'before' });

        const { result } = renderWrite();

        act(() => void client.refetchQueries({ queryKey: CATEGORIES_KEY }));
        await waitFor(() => expect(api.requests).toHaveLength(1));
        act(() => {
            client.setQueryData(CATEGORIES_KEY, { name: 'written' });
            void result.current.send('PATCH', '/api/categories/design', {});
        });
        await act(async () => api.release());

        await waitFor(() => expect(client.isMutating()).toBe(0));
        expect(result.current.list.data).toEqual({ name: 'written' });

        await waitFor(() => expect(api.requests.filter(({ method }) => method === 'GET')).toHaveLength(2));
        await act(async () => api.release());
        await waitFor(() => expect(result.current.list.data).toEqual({ name: 'read after it' }));
    });

    test('counts as a write in flight until it answers', async () => {
        api.answer('PATCH', '/api/categories/design', { held: true, body: {} });
        client.setQueryData(CATEGORIES_KEY, { name: 'before' });

        const { result } = renderWrite();

        act(() => void result.current.send('PATCH', '/api/categories/design', {}));
        await waitFor(() => expect(client.isMutating()).toBe(1));
        await act(async () => api.release());

        await waitFor(() => expect(client.isMutating()).toBe(0));
    });

    test('a tagged write is counted under its key, so a caller can wait for its own kind', async () => {
        api.answer('PUT', '/api/categories/order', { held: true, status: 204 });
        client.setQueryData(CATEGORIES_KEY, { name: 'before' });

        const { result } = renderHook(() => useListWrite([CATEGORIES_KEY], 'order'), { wrapper });

        act(() => void result.current('PUT', '/api/categories/order', {}));
        await waitFor(() => expect(client.isMutating({ mutationKey: writeKey([CATEGORIES_KEY], 'order') })).toBe(1));
        expect(client.isMutating({ mutationKey: writeKey([CATEGORIES_KEY], 'rename') })).toBe(0);
        await act(async () => api.release());

        await waitFor(() => expect(client.isMutating()).toBe(0));
    });

    test('answers a failure as data, without throwing', async () => {
        api.answer('PATCH', '/api/categories/design', { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } });
        client.setQueryData(CATEGORIES_KEY, { name: 'before' });

        const { result } = renderWrite();
        const answer: RequestResult<unknown> = await settled(() => result.current.send('PATCH', '/api/categories/design', {}));

        expect(answer.failure).toEqual({ status: 500, code: 'internal_error', retryable: true });
    });

    test('a 401 ends the session', async () => {
        api.answer('PATCH', '/api/categories/design', { status: 401, body: { error: { code: 'unauthorized', message: '', retryable: false } } });
        client.setQueryData(CATEGORIES_KEY, { name: 'before' });

        const { result } = renderWrite();

        await settled(() => result.current.send('PATCH', '/api/categories/design', {}));

        expect(navigations).toEqual(['/signed-out?next=%2Fall']);
    });

    test('forwards a longer timeout to the request', async () => {
        const timeout = spyOn(AbortSignal, 'timeout');

        try {
            api.answer('POST', '/api/subscriptions/s1/retry', { body: {} });
            client.setQueryData(CATEGORIES_KEY, { name: 'before' });

            const { result } = renderWrite();

            await settled(() => result.current.send('POST', '/api/subscriptions/s1/retry', undefined, { timeoutMs: 20_000 }));

            expect(timeout).toHaveBeenCalledWith(20_000);
        } finally {
            timeout.mockRestore();
        }
    });
});
