// The guest's server reads: no cookie sent, inputs checked before any fetch, a missing page or article as null, and any
// other failed answer thrown so the public cache never keeps it.

import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { stubApi, type ApiStub } from '../../helpers/api';

mock.module('server-only', () => ({}));

// cacheLife() refuses to run outside a Cache Components build.
const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {} }));
process.env.API_URL = 'http://api.test';

const { readGuestFeeds, readGuestFirstPage, readGuestItem } = await import('../../../src/features/guest/guest-server');

const FEED = '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21';

const ITEM = '1c7a2d0f-4b5e-4d3c-8a2f-8e9b6c7d5f32';

const SERVER_ERROR = { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } };

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => api.restore());

describe('readGuestFirstPage', () => {
    test('reads the scope’s first page without a cookie', async () => {
        const page = { items: [], nextCursor: null, asOf: '2026-12-18T15:00:00.000Z', hasPictures: null };

        api.answer('GET', '/api/guest/items', { body: page });

        expect(await readGuestFirstPage({ kind: 'category', id: 'world-news' })).toEqual(page);
        expect(api.requests).toEqual([{ method: 'GET', path: '/api/guest/items', body: undefined, cookie: null }]);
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

    test('throws on any other failed answer', async () => {
        api.answer('GET', '/api/guest/items', SERVER_ERROR);

        await expect(readGuestFirstPage({ kind: 'all' })).rejects.toThrow('500');
    });
});

describe('readGuestItem', () => {
    test('reads the article in its list without a cookie', async () => {
        api.answer('GET', `/api/guest/items/${ITEM}`, { body: { item: { id: ITEM }, newer: null, older: null } });

        expect((await readGuestItem({ kind: 'feed', id: FEED }, ITEM))?.item.id).toBe(ITEM);
        expect(api.requests[0]?.cookie).toBeNull();
    });

    test('is null for an id that is not a UUID or a scope outside the catalogue, without asking', async () => {
        expect(await readGuestItem({ kind: 'all' }, 'abc')).toBeNull();
        expect(await readGuestItem({ kind: 'category', id: 'knitting' }, ITEM)).toBeNull();
        expect(api.requests).toEqual([]);
    });

    test('is null for a missing article and throws on a server error', async () => {
        api.answer('GET', `/api/guest/items/${ITEM}`, { status: 404, body: {} }, SERVER_ERROR);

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
