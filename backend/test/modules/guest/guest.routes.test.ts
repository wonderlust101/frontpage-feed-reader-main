// /api/guest over HTTP: public, same answer signed in or out, and its cache and robots headers.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { eq, sql } from 'drizzle-orm';
import { slugify, type DiscoverResponse, type GuestFeedListResponse, type ItemCountsResponse, type ItemListResponse, type ItemResponse } from '@frontpage/shared';
import { CATALOGUE, MOODS } from '@frontpage/shared/catalogue';
import { applyCatalogueSync } from '../../../src/modules/guest/guest.catalogue';
import { feedIdByUrl, newGuestItem } from '../../helpers/guest-seed';
import { SAMPLE_UUID } from '../../helpers/factories';
import { env } from '../../../src/config/env';
import { feeds } from '../../../src/db/schema';
import { iconLink } from '../../../src/modules/images/images.links';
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

    test('the short id gives the same item, with shortId and the feed slug from its catalogue title', async () => {
        const byId = (await (await getItem(itemId)).json()) as ItemResponse;
        const byShortId = (await (await getItem(byId.item.shortId)).json()) as ItemResponse;

        expect(byShortId).toEqual(byId);
        expect(byId.item.feed.slug).toBe(slugify(CATALOGUE[0]!.feeds[0]!.title, 'feed'));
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

// Its own app: the site's server reads for every visitor from one address, so its key lifts the per-IP limit.
describe('the guest server key', () => {
    const KEY = 'a-guest-server-key-of-32-characters-at-least';
    let keyed: TestApp;

    beforeAll(async () => {
        keyed = await startTestApp();
        env.GUEST_SERVER_KEY = KEY;
    });

    afterAll(async () => {
        env.GUEST_SERVER_KEY = undefined;
        await keyed.close();
    });

    // 301 requests sending `key` (none when undefined); the last one's status.
    async function lastOf301(key: string | undefined) {
        const hit = () => fetch(`${keyed.url}/api/guest/items?limit=0`, { headers: key ? { 'X-Guest-Server-Key': key } : {} });
        let last = await hit();

        for (let i = 0; i < 300; i++)
            last = await hit();

        return last;
    }

    test('the matching key is never rate-limited; a wrong or missing one is, with no detail', async () => {
        expect((await lastOf301(KEY)).status).toBe(400);

        const wrong = await lastOf301('x'.repeat(KEY.length));

        expect(wrong.status).toBe(429);
        expect(await wrong.json()).toMatchObject({ error: { code: 'rate_limited' } });
        expect((await fetch(`${keyed.url}/api/guest/items?limit=0`)).status).toBe(429);
        expect((await fetch(`${keyed.url}/api/guest/items?limit=0`, { headers: { 'X-Guest-Server-Key': KEY } })).status).toBe(400);
    });

    test('an unset key on the API lets no header through', async () => {
        env.GUEST_SERVER_KEY = undefined;

        try {
            expect((await fetch(`${keyed.url}/api/guest/items?limit=0`, { headers: { 'X-Guest-Server-Key': KEY } })).status).toBe(429);
        } finally {
            env.GUEST_SERVER_KEY = KEY;
        }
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
        const catalogueFeeds = CATALOGUE.flatMap((category) => category.feeds.map((feed) => ({ feed, categoryId: category.id })));
        const signedIn = await (await signUp(server.url)).get('/api/guest/feeds');

        expect(res.status).toBe(200);
        expect(res.headers.get('cache-control')).toBe('public, s-maxage=300, stale-while-revalidate=600');
        expect(res.headers.get('x-robots-tag')).toBe('noindex');
        expect(res.headers.get('set-cookie')).toBeNull();
        expect(body.feeds.map((feed) => feed.id)).toEqual(await Promise.all(catalogueFeeds.map(({ feed }) => feedIdByUrl(server.db, feed.feedUrl))));
        expect(body.feeds.map((feed) => feed.categoryId)).toEqual(catalogueFeeds.map(({ categoryId }) => categoryId));
        expect(body.feeds[0]).toMatchObject({ title: catalogueFeeds[0]!.feed.title });
        expect(await signedIn.json()).toEqual(body);
    });

    test('each feed has exactly id, title, slug, categoryId, siteUrl, iconUrl, description and isFailing', async () => {
        const body = (await (await feedsRes()).json()) as GuestFeedListResponse;

        for (const feed of body.feeds)
            expect(Object.keys(feed).sort()).toEqual(['categoryId', 'description', 'iconUrl', 'id', 'isFailing', 'siteUrl', 'slug', 'title']);
    });

    test('each feed carries the catalogue description', async () => {
        const body = (await (await feedsRes()).json()) as GuestFeedListResponse;

        expect(body.feeds.map((feed) => feed.description)).toEqual(CATALOGUE.flatMap((category) => category.feeds.map((feed) => feed.description)));
    });

    test('a feed that moved to a new URL (a permanent redirect) keeps its description', async () => {
        const moved = CATALOGUE.at(-1)!.feeds.at(-1)!;
        const id = await feedIdByUrl(server.db, moved.feedUrl);

        await server.db.update(feeds).set({ url: 'https://moved.example/feed' }).where(eq(feeds.id, id));

        const body = (await (await feedsRes()).json()) as GuestFeedListResponse;

        expect(moved.description).not.toBe('');
        expect(body.feeds.find((feed) => feed.id === id)?.description).toBe(moved.description);
    });

    test('a feed is failing after 5 failed checks in a row, not 4', async () => {
        const id = await feedIdByUrl(server.db, CATALOGUE[0]!.feeds[0]!.feedUrl);
        const isFailingAfter = async (consecutiveFailures: number) => {
            await server.db.update(feeds).set({ consecutiveFailures }).where(eq(feeds.id, id));

            return ((await (await feedsRes()).json()) as GuestFeedListResponse).feeds.find((feed) => feed.id === id)?.isFailing;
        };

        expect(await isFailingAfter(4)).toBe(false);
        expect(await isFailingAfter(5)).toBe(true);
    });

    test('a feed slug comes from its catalogue title ("Bon Appétit" → bon-appetit)', async () => {
        const body = (await (await feedsRes()).json()) as GuestFeedListResponse;

        expect(body.feeds.find((feed) => feed.title === 'Bon Appétit')?.slug).toBe('bon-appetit');
    });

    test('iconUrl is the content-addressed icon link when the feed has an icon, else null', async () => {
        const first = CATALOGUE[0]!.feeds[0]!;
        const id = await feedIdByUrl(server.db, first.feedUrl);

        await server.db.update(feeds).set({ iconHash: 'a'.repeat(64) }).where(eq(feeds.id, id));

        const body = (await (await feedsRes()).json()) as GuestFeedListResponse;

        expect(body.feeds[0]!.iconUrl).toBe(iconLink(id, 'a'.repeat(64)));
        expect(body.feeds[1]!.iconUrl).toBeNull();
    });

    test('siteUrl is the feed\'s, the catalogue\'s while the feed has none, and null unless it is a web URL', async () => {
        const [a, b] = CATALOGUE[0]!.feeds;
        const [idA, idB] = await Promise.all([feedIdByUrl(server.db, a!.feedUrl), feedIdByUrl(server.db, b!.feedUrl)]);
        const siteUrls = async () => (await (await feedsRes()).json() as GuestFeedListResponse).feeds.slice(0, 2).map((feed) => feed.siteUrl);

        await server.db.update(feeds).set({ siteUrl: null }).where(eq(feeds.id, idA));
        await server.db.update(feeds).set({ siteUrl: 'https://refreshed.example/' }).where(eq(feeds.id, idB));
        expect(await siteUrls()).toEqual([a!.siteUrl, 'https://refreshed.example/']);

        await server.db.update(feeds).set({ siteUrl: 'javascript:alert(1)' }).where(eq(feeds.id, idB));
        expect((await siteUrls())[1]).toBeNull();
    });

    test('leaves out feeds that are not in the catalogue', async () => {
        const other = await server.db.insert(feeds).values({ url: 'https://not-in-catalogue.example/feed', title: 'Other' }).returning({ id: feeds.id });
        const body = (await (await feedsRes()).json()) as GuestFeedListResponse;

        expect(body.feeds.map((feed) => feed.id)).not.toContain(other[0]!.id);
    });
});

describe('/api/guest/discover', () => {
    test('sends every category with public cache and noindex, same signed in or out', async () => {
        const res = await fetch(`${server.url}/api/guest/discover`);
        const body = (await res.json()) as DiscoverResponse;
        const signedIn = await (await signUp(server.url)).get('/api/guest/discover');

        expect(res.status).toBe(200);
        expect(res.headers.get('cache-control')).toBe('public, s-maxage=300, stale-while-revalidate=600');
        expect(res.headers.get('x-robots-tag')).toBe('noindex');
        expect(res.headers.get('set-cookie')).toBeNull();
        expect(body.categories.map((category) => category.id)).toEqual(MOODS.flatMap((mood) => mood.categories));
        expect(signedIn.status).toBe(200);
        expect(signedIn.headers.get('set-cookie')).toBeNull();
        expect(await signedIn.json()).toEqual(body);
    });

    test('an error is never cached', async () => {
        const broken = await startTestApp();

        try {
            await broken.db.execute(sql`alter table starter_feeds rename to gone`);

            const res = await fetch(`${broken.url}/api/guest/discover`);

            expect(res.status).toBe(500);
            expect(res.headers.get('cache-control')).toBe('no-store');
        } finally {
            await broken.close();
        }
    });

    test('30 requests a minute pass and the 31st is 429, no-store; the site\'s server key never counts', async () => {
        const KEY = 'a-guest-server-key-of-32-characters-at-least';
        const limited = await startTestApp();
        const hit = (path = 'discover', headers = {}) => fetch(`${limited.url}/api/guest/${path}`, { headers });
        const withKey = () => hit('discover', { 'X-Guest-Server-Key': KEY });

        env.GUEST_SERVER_KEY = KEY;

        try {
            for (let i = 0; i < 31; i++)
                expect((await withKey()).status).toBe(200);

            for (let i = 0; i < 30; i++)
                expect((await hit()).status).toBe(200);

            const over = await hit();

            expect(over.status).toBe(429);
            expect(over.headers.get('cache-control')).toBe('no-store');
            expect(await over.json()).toMatchObject({ error: { code: 'rate_limited', message: 'Too many requests. Try again in a minute.' } });
            expect((await withKey()).status).toBe(200);
            // The other guest reads keep the router's own, higher limit.
            expect((await hit('feeds')).status).toBe(200);
        } finally {
            env.GUEST_SERVER_KEY = undefined;
            await limited.close();
        }
    });
});
