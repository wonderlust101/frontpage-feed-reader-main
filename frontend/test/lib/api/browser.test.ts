// apiRequest: the one browser call to the API, with the session cookie, a typed failure for every
// error body, and status 0 when the request never reached the API.

import { afterEach, describe, expect, test } from 'bun:test';
import { apiQuery, apiRequest, RequestError } from '../../../src/lib/api/browser';

interface Call { url: string; init: RequestInit }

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

describe('apiRequest', () => {
    test('returns the data on success', async () => {
        stubFetch(() => json(200, { categories: [] }));

        const result = await apiRequest<{ categories: [] }>('GET', '/api/categories');

        expect(result).toEqual({ data: { categories: [] }, failure: null });
    });

    test('sends the method, the path, the cookie and a JSON body', async () => {
        const calls = stubFetch(() => json(200, { category: {} }));

        await apiRequest('PATCH', '/api/categories/abc', { name: 'Film' });

        expect(calls[0]?.url.endsWith('/api/categories/abc')).toBe(true);
        expect(calls[0]?.init.method).toBe('PATCH');
        expect(calls[0]?.init.credentials).toBe('include');
        expect(calls[0]?.init.body).toBe('{"name":"Film"}');
        expect(calls[0]?.init.headers).toEqual({ 'Content-Type': 'application/json' });
    });

    test('sends no body or content type without one', async () => {
        const calls = stubFetch(() => json(200, { undo: null }));

        await apiRequest('DELETE', '/api/categories/abc');

        expect(calls[0]?.init.body).toBeUndefined();
        expect(calls[0]?.init.headers).toBeUndefined();
    });

    test('answers a 204 (no body) with undefined data, not a failure', async () => {
        stubFetch(() => new Response(null, { status: 204 }));

        expect(await apiRequest('POST', '/api/pins', { pins: [] })).toEqual({ data: undefined, failure: null });
    });

    test('reads the code and retryable flag from an error body', async () => {
        stubFetch(() => json(409, { error: { code: 'category_name_taken', message: 'Taken', retryable: false } }));

        const result = await apiRequest('POST', '/api/categories', { name: 'Film' });

        expect(result.failure).toEqual({ status: 409, code: 'category_name_taken', retryable: false });
    });

    test("reads a feed site's own status from an error body", async () => {
        stubFetch(() => json(502, { error: { code: 'http_4xx', message: 'Forbidden', retryable: false, upstreamStatus: 403 } }));

        const result = await apiRequest('POST', '/api/subscriptions', { url: 'blocked.example' });

        expect(result.failure).toEqual({ status: 502, code: 'http_4xx', retryable: false, upstreamStatus: 403 });
    });

    test('treats a server error without a JSON body as retryable, with no code', async () => {
        stubFetch(() => new Response('Bad gateway', { status: 502 }));

        const result = await apiRequest('GET', '/api/categories');

        expect(result.failure).toEqual({ status: 502, code: undefined, retryable: true });
    });

    test('treats a client error without a JSON body as not retryable', async () => {
        stubFetch(() => new Response('', { status: 404 }));

        const result = await apiRequest('GET', '/api/categories');

        expect(result.failure).toEqual({ status: 404, code: undefined, retryable: false });
    });

    test('reports status 0 when the request throws, and whether the browser is offline', async () => {
        stubFetch(() => {
            throw new TypeError('Failed to fetch');
        });

        const onLine = Object.getOwnPropertyDescriptor(globalThis.navigator, 'onLine');

        try {
            Object.defineProperty(globalThis.navigator, 'onLine', { configurable: true, get: () => false });

            const result = await apiRequest('GET', '/api/categories');

            expect(result.failure).toEqual({ status: 0, retryable: true, offline: true });
        } finally {
            if (onLine)
                Object.defineProperty(globalThis.navigator, 'onLine', onLine);
            else
                delete (globalThis.navigator as { onLine?: boolean }).onLine;
        }
    });
});

describe('apiRequest limits', () => {
    test('a 429 carries how many seconds to wait', async () => {
        stubFetch(() => new Response(JSON.stringify({ error: { code: 'rate_limited', message: '', retryable: true } }), { status: 429, headers: { 'Retry-After': '5' } }));

        const { failure } = await apiRequest('POST', '/api/subscriptions/s1/retry');

        expect(failure?.retryAfterSeconds).toBe(5);
    });

    test('says when it was the wait that ended it, not whoever asked', async () => {
        // As a real fetch: it answers nothing, and ends when its signal does.
        globalThis.fetch = ((_url: string, { signal }: RequestInit) =>
            new Promise((_resolve, reject) => {
                if (signal!.aborted)
                    reject(signal!.reason as Error);

                signal!.addEventListener('abort', () => reject(signal!.reason as Error));
            })) as typeof fetch;

        const late = await apiRequest('GET', '/api/x', undefined, undefined, { timeoutMs: 1 });
        const cancelled = await apiRequest('GET', '/api/x', undefined, AbortSignal.abort());

        expect(late.failure).toMatchObject({ status: 0, retryable: true, timedOut: true });
        expect(cancelled.failure?.timedOut).toBeUndefined();
    });

    test('a longer timeout is used when asked for', async () => {
        const realTimeout = AbortSignal.timeout;
        const asked: number[] = [];

        AbortSignal.timeout = (ms: number) => {
            asked.push(ms);

            return realTimeout.call(AbortSignal, ms);
        };
        stubFetch(() => json(200, {}));

        try {
            await apiRequest('POST', '/api/x', undefined, undefined, { timeoutMs: 20_000 });
            await apiRequest('POST', '/api/x');
        } finally {
            AbortSignal.timeout = realTimeout;
        }

        expect(asked).toEqual([20_000, 10_000]);
    });
});

describe('apiQuery', () => {
    test('resolves the body on success', async () => {
        stubFetch(() => json(200, { categories: [] }));

        expect(await apiQuery('/api/categories')).toEqual({ categories: [] });
    });

    test('throws a RequestError carrying the failure', async () => {
        stubFetch(() => json(409, { error: { code: 'category_name_taken', message: 'Taken', retryable: false } }));

        const error = await apiQuery('/api/categories').catch((caught: unknown) => caught);

        expect(error).toBeInstanceOf(RequestError);
        expect((error as RequestError).failure).toEqual({ status: 409, code: 'category_name_taken', retryable: false });
    });

    test('passes its signal on, so a cancelled read stops', async () => {
        const calls = stubFetch(() => json(200, {}));
        const controller = new AbortController();

        await apiQuery('/api/categories', controller.signal);
        controller.abort();

        expect(calls[0]?.init.signal?.aborted).toBeTrue();
    });

    test('leaves the cookie behind when asked to', async () => {
        const calls = stubFetch(() => json(200, {}));

        await apiQuery('/api/guest/feeds', undefined, { credentials: 'omit' });

        expect(calls[0]?.init.credentials).toBe('omit');
    });
});
