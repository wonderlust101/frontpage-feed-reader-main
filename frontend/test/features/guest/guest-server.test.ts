// The guest's server reads: no cookie sent, inputs checked before any fetch, a missing page or article as null, and any
// other failed answer thrown so the public cache never keeps it.

import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { stubApi, type ApiStub } from '../../helpers/api';

mock.module('server-only', () => ({}));

// cacheLife() refuses to run outside a Cache Components build.
const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {} }));
process.env.API_URL = 'http://api.test';

const { readGuestFeeds, readGuestFirstPage, readGuestItem, readGuestWeekCount } = await import('../../../src/features/guest/guest-server');

const FEED = '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21';

// An article's short id, its address part.
const ITEM = 'x7Kp2mQa';

const SERVER_ERROR = { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } };

const KEY = 'k'.repeat(32);

let api: ApiStub;

// The X-Guest-Server-Key each request sent (the stub keeps only the cookie).
let keys: (string | null)[];

beforeEach(() => {
    api = stubApi();
    keys = [];

    const stubbed = globalThis.fetch;

    globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
        keys.push(new Headers(init?.headers).get('x-guest-server-key'));

        return stubbed(input, init);
    }) as typeof fetch;
});

afterEach(() => {
    delete process.env.GUEST_SERVER_KEY;
    api.restore();
});

describe('readGuestWeekCount', () => {
    test("a catalogue feed's new articles of the last 7 days, from a whole minute; null for another feed", async () => {
        const counts = { total: { items: 90, unread: 20 }, categories: [], feeds: [{ feedId: FEED, categoryId: 'science', items: 90, unread: 20 }] };

        api.answer('GET', '/api/guest/items/counts', { body: counts }, { body: counts });

        expect(await readGuestWeekCount(FEED)).toBe(20);
        expect(await readGuestWeekCount('another')).toBeNull();

        const since = new URLSearchParams(api.queries[0]).get('since') ?? '';

        // Floored, so reads within a minute share one address.
        expect(since).toEndWith(':00.000Z');
        expect((Date.now() - Date.parse(since)) / 86_400_000).toBeCloseTo(7, 2);
    });

    test('throws a failed read, so it is never kept', async () => {
        api.answer('GET', '/api/guest/items/counts', SERVER_ERROR);

        await expect(readGuestWeekCount(FEED)).rejects.toThrow('500');
    });
});

describe('readGuestFirstPage', () => {
    test('reads the scope’s first page without a cookie', async () => {
        const page = { items: [], nextCursor: null, asOf: '2026-12-18T15:00:00.000Z', hasPictures: null };

        api.answer('GET', '/api/guest/items', { body: page });

        expect(await readGuestFirstPage({ kind: 'category', id: 'world-news' })).toEqual(page);
        expect(api.requests).toEqual([{ method: 'GET', path: '/api/guest/items', body: undefined, cookie: null }]);
        expect(api.queries).toEqual(['category=world-news']);
    });

    test('is null for a scope outside the catalogue, without asking', async () => {
        expect(await readGuestFirstPage({ kind: 'category', id: 'knitting' })).toBeNull();
        expect(await readGuestFirstPage({ kind: 'feed', id: 'abc' })).toBeNull();
        expect(api.requests).toEqual([]);
    });

    test('is null when the API has no such feed', async () => {
        api.answer('GET', '/api/guest/items', { status: 404, body: { error: { code: 'feed_not_found', message: '', retryable: false } } });

        expect(await readGuestFirstPage({ kind: 'feed', id: FEED })).toBeNull();
    });

    test('throws on a 404 that isn\'t the API\'s own not-found answer', async () => {
        api.answer('GET', '/api/guest/items', { status: 404, body: { message: 'Application not found' } });

        await expect(readGuestFirstPage({ kind: 'feed', id: FEED })).rejects.toThrow('404');
    });

    test('sends the server key only when it is set', async () => {
        const page = { items: [], nextCursor: null, asOf: '2026-12-18T15:00:00.000Z', hasPictures: null };

        api.answer('GET', '/api/guest/items', { body: page }, { body: page });
        await readGuestFirstPage({ kind: 'all' });
        process.env.GUEST_SERVER_KEY = KEY;
        await readGuestFirstPage({ kind: 'all' });

        expect(keys).toEqual([null, KEY]);
    });

    test('throws on any other failed answer', async () => {
        api.answer('GET', '/api/guest/items', SERVER_ERROR);

        await expect(readGuestFirstPage({ kind: 'all' })).rejects.toThrow('500');
    });
});

describe('readGuestItem', () => {
    test('reads the article in its list without a cookie', async () => {
        api.answer('GET', '/api/guest/feeds', { body: { feeds: [{ id: FEED }] } });
        api.answer('GET', `/api/guest/items/${ITEM}`, { body: { item: { id: ITEM }, newer: null, older: null } });

        expect((await readGuestItem({ kind: 'feed', id: FEED }, ITEM))?.item.id).toBe(ITEM);
        expect(api.requests.every((request) => request.cookie === null)).toBeTrue();
        expect(api.queries).toEqual(['', `feed=${FEED}`]);
    });

    test('is null for a feed outside the catalogue\'s feeds, without asking for the article', async () => {
        api.answer('GET', '/api/guest/feeds', { body: { feeds: [] } });

        expect(await readGuestItem({ kind: 'feed', id: FEED }, ITEM)).toBeNull();
        expect(api.requests.map((request) => request.path)).toEqual(['/api/guest/feeds']);
    });

    test('is null for an address part that is not a short id (an old UUID too) or a scope outside the catalogue, without asking', async () => {
        expect(await readGuestItem({ kind: 'all' }, 'abc')).toBeNull();
        expect(await readGuestItem({ kind: 'all' }, '1c7a2d0f-4b5e-4d3c-8a2f-8e9b6c7d5f32')).toBeNull();
        expect(await readGuestItem({ kind: 'category', id: 'knitting' }, ITEM)).toBeNull();
        expect(api.requests).toEqual([]);
    });

    test('is null for a missing article and throws on a server error', async () => {
        api.answer('GET', `/api/guest/items/${ITEM}`, { status: 404, body: { error: { code: 'item_not_found', message: '', retryable: false } } }, SERVER_ERROR);

        expect(await readGuestItem({ kind: 'all' }, ITEM)).toBeNull();
        await expect(readGuestItem({ kind: 'all' }, ITEM)).rejects.toThrow('500');
    });
});

describe('readGuestFeeds', () => {
    test('reads the catalogue’s feeds without a cookie', async () => {
        api.answer('GET', '/api/guest/feeds', { body: { feeds: [] } });

        expect(await readGuestFeeds()).toEqual({ feeds: [] });
        expect(api.requests[0]?.cookie).toBeNull();
    });

    test('throws on a failed answer, a 404 included', async () => {
        api.answer('GET', '/api/guest/feeds', SERVER_ERROR, { status: 404, body: {} });

        await expect(readGuestFeeds()).rejects.toThrow('500');
        await expect(readGuestFeeds()).rejects.toThrow('404');
    });
});
