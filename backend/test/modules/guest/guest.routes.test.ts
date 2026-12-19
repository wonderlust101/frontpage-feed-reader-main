// /api/guest over HTTP: public, same answer signed in or out, and its cache and robots headers.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import type { GuestFeedListResponse, ItemCountsResponse, ItemListResponse, ItemResponse } from '@frontpage/shared';
import { CATALOGUE } from '@frontpage/shared/catalogue';
import { applyCatalogueSync } from '../../../src/modules/guest/guest.catalogue';
import { feedIdByUrl, newGuestItem } from '../../helpers/guest-seed';
import { SAMPLE_UUID } from '../../helpers/factories';
import { feeds } from '../../../src/db/schema';
import { signUp, startTestApp, type TestApp } from '../../helpers/test-app';

let server: TestApp;
let itemId: string;

beforeAll(async () => {
    server = await startTestApp();
    await applyCatalogueSync(server.db, CATALOGUE);

    const feedId = await feedIdByUrl(server.db, CATALOGUE[0]!.feeds[0]!.feedUrl);

    itemId = await newGuestItem(server.db, feedId, new Date(), 1);
});

afterAll(async () => {
    await server.close();
});

const get = (path: string) => fetch(`${server.url}/api/guest/items${path}`);

describe('/api/guest/items', () => {
    test('sends public cache and noindex headers; 404 and 400 have noindex and no-store', async () => {
        const ok = await get('');

        expect(ok.status).toBe(200);
        expect(ok.headers.get('cache-control')).toBe('public, s-maxage=300, stale-while-revalidate=600');
        expect(ok.headers.get('x-robots-tag')).toBe('noindex');

        for (const [path, status] of [[`?feed=${SAMPLE_UUID}`, 404], ['?category=nope', 404], ['?limit=0', 400]] as const) {
            const bad = await get(path);

            expect(bad.status).toBe(status);
            expect(bad.headers.get('x-robots-tag')).toBe('noindex');
            expect(bad.headers.get('cache-control')).toBe('no-store');
        }
    });

    test('same answer signed in and signed out', async () => {
        const reader = await signUp(server.url);
        const out = await get('');
        const signedIn = await reader.get('/api/guest/items');
        const outBody = (await out.json()) as ItemListResponse;
        const inBody = (await signedIn.json()) as ItemListResponse;

        expect(signedIn.status).toBe(200);
        expect(outBody.items).toHaveLength(1);
        // asOf is the database's clock, so it may differ between two calls.
        expect({ ...inBody, asOf: 0 }).toEqual({ ...outBody, asOf: 0 });
        expect(out.headers.get('set-cookie')).toBeNull();
        expect(signedIn.headers.get('set-cookie')).toBeNull();
    });
});

describe('/api/guest/items/:id', () => {
    const getItem = (id: string, query = '') => fetch(`${server.url}/api/guest/items/${id}${query}`);

    test('sends the item with public cache, noindex and no cookie', async () => {
        const res = await getItem(itemId);
        const body = (await res.json()) as ItemResponse;

        expect(res.status).toBe(200);
        expect(body.item.id).toBe(itemId);
        expect(res.headers.get('cache-control')).toBe('public, s-maxage=300, stale-while-revalidate=600');
        expect(res.headers.get('x-robots-tag')).toBe('noindex');
        expect(res.headers.get('set-cookie')).toBeNull();
    });

    test('bad id is 404 and a bad scope is 400, both no-store', async () => {
        for (const [res, status] of [
            [await getItem('nope'), 404],
            [await getItem(SAMPLE_UUID), 404],
            [await getItem(itemId, '?feed=a&category=b'), 400],
        ] as const) {
            expect(res.status).toBe(status);
            expect(res.headers.get('x-robots-tag')).toBe('noindex');
            expect(res.headers.get('cache-control')).toBe('no-store');
        }
    });
});

// Its own app: it uses up the per-IP quota of the guest router, which the tests above must not hit.
describe('the guest rate limit', () => {
    let limited: TestApp;

    beforeAll(async () => {
        limited = await startTestApp();
    });

    afterAll(async () => {
        await limited.close();
    });

    test('a rate-limited reply carries noindex and no-store', async () => {
        const hit = () => fetch(`${limited.url}/api/guest/items?limit=0`);
        let last = await hit();

        for (let i = 0; i < 300 && last.status !== 429; i++)
            last = await hit();

        expect(last.status).toBe(429);
        expect(last.headers.get('x-robots-tag')).toBe('noindex');
        expect(last.headers.get('cache-control')).toBe('no-store');
    });
});

// Its own app too: it needs the per-IP quota untouched to find the exact boundary.
describe('the guest rate limit boundary', () => {
    let fresh: TestApp;

    beforeAll(async () => {
        fresh = await startTestApp();
    });

    afterAll(async () => {
        await fresh.close();
    });

    test('300 requests in a minute pass; the 301st is 429 rate_limited with Retry-After', async () => {
        const hit = () => fetch(`${fresh.url}/api/guest/items?limit=0`);
        const statuses = new Set<number>();

        for (let i = 0; i < 300; i++)
            statuses.add((await hit()).status);

        const over = await hit();

        expect([...statuses]).toEqual([400]);
        expect(over.status).toBe(429);
        expect(await over.json()).toMatchObject({ error: { code: 'rate_limited', message: 'Too many requests. Try again in a minute.' } });
        expect(Number(over.headers.get('retry-after'))).toBeGreaterThan(0);
    });
});

describe('/api/guest/items/counts', () => {
    const counts = (query = '?since=2020-01-01T00:00:00Z') => fetch(`${server.url}/api/guest/items/counts${query}`);

    test('200 sends public cache and noindex, no cookie, and is not read as an item id', async () => {
        const res = await counts();
        const body = (await res.json()) as ItemCountsResponse;

        expect(res.status).toBe(200);
        expect(res.headers.get('cache-control')).toBe('public, s-maxage=300, stale-while-revalidate=600');
        expect(res.headers.get('x-robots-tag')).toBe('noindex');
        expect(res.headers.get('set-cookie')).toBeNull();
        expect(body.total.items).toBe(1);
    });

    test('a missing or invalid since is 400, no-store', async () => {
        for (const query of ['', '?since=nope']) {
            const res = await counts(query);

            expect(res.status).toBe(400);
            expect(res.headers.get('x-robots-tag')).toBe('noindex');
            expect(res.headers.get('cache-control')).toBe('no-store');
        }
    });
});

describe('/api/guest/feeds', () => {
    const feedsRes = () => fetch(`${server.url}/api/guest/feeds`);

    test('lists the catalogue feeds with public cache and noindex, same signed in or out', async () => {
        const res = await feedsRes();
        const body = (await res.json()) as GuestFeedListResponse;
        const first = CATALOGUE[0]!.feeds[0]!;
        const signedIn = await (await signUp(server.url)).get('/api/guest/feeds');

        expect(res.status).toBe(200);
        expect(res.headers.get('cache-control')).toBe('public, s-maxage=300, stale-while-revalidate=600');
        expect(res.headers.get('x-robots-tag')).toBe('noindex');
        expect(res.headers.get('set-cookie')).toBeNull();
        expect(body.feeds).toHaveLength(CATALOGUE.flatMap((category) => category.feeds).length);
        expect(body.feeds[0]).toMatchObject({ id: await feedIdByUrl(server.db, first.feedUrl), title: first.title, categoryId: CATALOGUE[0]!.id });
        expect(body.feeds[0]).toHaveProperty('siteUrl');
        expect(body.feeds[0]).toHaveProperty('iconUrl');
        expect(await signedIn.json()).toEqual(body);
    });

    test('leaves out feeds that are not in the catalogue (the rate limit is router-wide)', async () => {
        const other = await server.db.insert(feeds).values({ url: 'https://not-in-catalogue.example/feed', title: 'Other' }).returning({ id: feeds.id });
        const body = (await (await feedsRes()).json()) as GuestFeedListResponse;

        expect(body.feeds.map((feed) => feed.id)).not.toContain(other[0]!.id);
    });
});
