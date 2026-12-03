// GET /api/fetch over HTTP: signed out, the route answers 401 before reading the URL or fetching anything; signed in,
// it answers the feed. The controller's behavior is in feeds.controller.test.ts; the limit in rate-limit.test.ts.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import type { FetchFeedResponse } from '@frontpage/shared';
import { startFeedServer } from '../../helpers/feed-server';
import { signUp, startTestApp, type TestApp } from '../../helpers/test-app';

const UNAUTHORIZED = { error: { code: 'unauthorized', message: 'Sign in to continue', retryable: false } };

let api: TestApp;
let upstream: ReturnType<typeof startFeedServer>;

beforeAll(async () => {
    api = await startTestApp();
    upstream = startFeedServer();
});

afterAll(async () => {
    await upstream.stop();
    await api.close();
});

// Calls GET /api/fetch signed out, with `query` as the query string.
function fetchSignedOut(query: string) {
    return fetch(`${api.url}/api/fetch${query}`);
}

describe('GET /api/fetch signed out', () => {
    test('→ 401 unauthorized', async () => {
        const res = await fetchSignedOut(`?url=${encodeURIComponent(`${upstream.url}/feed.xml`)}`);

        expect(res.status).toBe(401);
        expect(await res.json()).toEqual(UNAUTHORIZED);
    });

    test('auth runs before validation: a missing or bad url is still 401, not 400', async () => {
        expect((await fetchSignedOut('')).status).toBe(401);
        expect((await fetchSignedOut('?url=http%3A%2F%2F')).status).toBe(401);
    });

    test('a signed-out caller never reaches the feed server or the rate limiter', async () => {
        const url = `${upstream.url}/signed-out.xml`;

        for (let i = 0; i < 35; i++)
            expect((await fetchSignedOut(`?url=${encodeURIComponent(url)}`)).status).toBe(401);

        expect(upstream.hits['/signed-out.xml']).toBeUndefined();
    });
});

describe('GET /api/fetch signed in', () => {
    test('→ 200 with the feed, cacheable privately for 5 minutes', async () => {
        const reader = await signUp(api.url);

        const res = await reader.get(`/api/fetch?url=${encodeURIComponent(`${upstream.url}/feed.xml`)}`);

        expect(res.status).toBe(200);
        expect(res.headers.get('cache-control')).toBe('private, max-age=300');
        expect(((await res.json()) as FetchFeedResponse).feed.title).toBe('CDATA & Title');
    });
});
