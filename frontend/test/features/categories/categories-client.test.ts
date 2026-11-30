// categoryRequest: the one browser call to the categories API, with the session cookie, a typed failure for every
// error body, and status 0 when the request never reached the API.

import { afterEach, describe, expect, test } from 'bun:test';
import { categoryRequest } from '../../../src/features/categories/categories-client';

type Call = { url: string; init: RequestInit };

const realFetch = globalThis.fetch;

function stubFetch(answer: () => Response | Promise<Response>): Call[] {
    const calls: Call[] = [];

    globalThis.fetch = (async (url: string, init: RequestInit) => {
        calls.push({ url, init });

        return answer();
    }) as typeof fetch;

    return calls;
}

function json(status: number, body: unknown): Response {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

afterEach(() => {
    globalThis.fetch = realFetch;
});

describe('categoryRequest', () => {
    test('returns the data on success', async () => {
        stubFetch(() => json(200, { categories: [] }));

        const result = await categoryRequest<{ categories: [] }>('GET', '');

        expect(result).toEqual({ data: { categories: [] }, failure: null });
    });

    test('sends the method, the path, the cookie and a JSON body', async () => {
        const calls = stubFetch(() => json(200, { category: {} }));

        await categoryRequest('PATCH', '/abc', { name: 'Film' });

        expect(calls[0]?.url.endsWith('/api/categories/abc')).toBe(true);
        expect(calls[0]?.init.method).toBe('PATCH');
        expect(calls[0]?.init.credentials).toBe('include');
        expect(calls[0]?.init.body).toBe('{"name":"Film"}');
        expect(calls[0]?.init.headers).toEqual({ 'Content-Type': 'application/json' });
    });

    test('sends no body or content type without one', async () => {
        const calls = stubFetch(() => json(200, { undo: null }));

        await categoryRequest('DELETE', '/abc');

        expect(calls[0]?.init.body).toBeUndefined();
        expect(calls[0]?.init.headers).toBeUndefined();
    });

    test('reads the code and retryable flag from an error body', async () => {
        stubFetch(() => json(409, { error: { code: 'category_name_taken', message: 'Taken', retryable: false } }));

        const result = await categoryRequest('POST', '', { name: 'Film' });

        expect(result.failure).toEqual({ status: 409, code: 'category_name_taken', retryable: false });
    });

    test('treats a server error without a JSON body as retryable, with no code', async () => {
        stubFetch(() => new Response('Bad gateway', { status: 502 }));

        const result = await categoryRequest('GET', '');

        expect(result.failure).toEqual({ status: 502, code: undefined, retryable: true });
    });

    test('treats a client error without a JSON body as not retryable', async () => {
        stubFetch(() => new Response('', { status: 404 }));

        const result = await categoryRequest('GET', '');

        expect(result.failure).toEqual({ status: 404, code: undefined, retryable: false });
    });

    test('reports status 0 when the request throws, and whether the browser is offline', async () => {
        stubFetch(() => {
            throw new TypeError('Failed to fetch');
        });

        const onLine = Object.getOwnPropertyDescriptor(globalThis.navigator, 'onLine');

        try {
            Object.defineProperty(globalThis.navigator, 'onLine', { configurable: true, get: () => false });

            const result = await categoryRequest('GET', '');

            expect(result.failure).toEqual({ status: 0, retryable: true, offline: true });
        } finally {
            if (onLine)
                Object.defineProperty(globalThis.navigator, 'onLine', onLine);
        }
    });
});
