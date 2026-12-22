// /api/items over HTTP: signed out, every route answers 401 before reading the query, the id or the body; signed in,
// each answers with its status and body shape. What the services do is in items.service.test.ts and
// items.read-state.test.ts.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import type { RequestHandler } from 'express';
import type { ItemCountsResponse, ItemListResponse, ItemResponse, MarkAllReadResponse, MarkItemsReadResponse, UndoMarkAllReadResponse } from '@frontpage/shared';
import { encodeCursor } from '../../../src/modules/items/items.cursor';
import { itemsRouter } from '../../../src/modules/items/items.routes';
import { startFeedServer } from '../../helpers/feed-server';
import { signUp, startTestApp, type ApiClient, type TestApp } from '../../helpers/test-app';
import { SAMPLE_UUID } from '../../helpers/factories';

// Stands in for requireAuth where only the router's own layers matter.
const passThrough: RequestHandler = (_req, _res, next) => next();

const UNAUTHORIZED = { error: { code: 'unauthorized', message: 'Sign in to continue', retryable: false } };

let server: TestApp;
let upstream: ReturnType<typeof startFeedServer>;

beforeAll(async () => {
    server = await startTestApp();
    upstream = startFeedServer();
});

afterAll(async () => {
    await upstream.stop();
    await server.close();
});

// GETs /api/items + `path`, signed out.
function get(path: string) {
    return fetch(`${server.url}/api/items${path}`);
}

// Sends `body` as JSON to /api/items + `path`, signed out.
function send(method: 'PUT' | 'POST', path: string, body: unknown) {
    return fetch(`${server.url}/api/items${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}

describe('/api/items signed out', () => {
    test.each(['', '/counts', `/${SAMPLE_UUID}`])('GET /api/items%s → 401 unauthorized', async (path) => {
        const res = await get(path);

        expect(res.status).toBe(401);
        expect(await res.json()).toEqual(UNAUTHORIZED);
    });

    test('auth runs before validation: bad parameters or a bad id are still 401, not 400 or 404', async () => {
        expect((await get('?feed=x&category=y&limit=0&cursor=%25')).status).toBe(401);
        expect((await get('?limit=1&limit=2')).status).toBe(401);
        expect((await get('?feed=not-a-uuid')).status).toBe(401);
        expect((await get('/not-a-uuid')).status).toBe(401);
    });
});

describe('/api/items read-state writes signed out', () => {
    test.each([
        ['PUT', '/read', { itemIds: [SAMPLE_UUID], isRead: true }],
        ['POST', '/mark-all-read', {}],
        ['POST', '/mark-all-read/undo', { cutoffs: [], marks: [] }],
    ] as const)('%s /api/items%s → 401 unauthorized', async (method, path, body) => {
        const res = await send(method, path, body);

        expect(res.status).toBe(401);
        expect(await res.json()).toEqual(UNAUTHORIZED);
    });

    test('auth runs before validation: bad bodies are still 401, not 400 or 404', async () => {
        expect((await send('PUT', '/read', { itemIds: 'nope' })).status).toBe(401);
        expect((await send('POST', '/mark-all-read', { feed: 'nope', category: 'nope' })).status).toBe(401);
        expect((await send('POST', '/mark-all-read/undo', [])).status).toBe(401);
        expect((await send('POST', '/mark-all-read/undo', null)).status).toBe(401);
        expect((await send('PUT', '/read', 'read')).status).toBe(401);
    });
});

// Signs up a new reader who follows the fake server's feed; returns the client and the first page of their items.
async function readerWithItems(): Promise<{ reader: ApiClient; page: ItemListResponse }> {
    const reader = await signUp(server.url);

    await reader.send('POST', '/api/subscriptions', { url: `${upstream.url}/feed.xml` });

    return { reader, page: (await (await reader.get('/api/items')).json()) as ItemListResponse };
}

describe('/api/items signed in', () => {
    test('GET / → 200 with a page of items, its cursor and asOf', async () => {
        const { page } = await readerWithItems();

        expect(page.items.length).toBeGreaterThan(0);
        expect(page.items[0]).toMatchObject({ isRead: false, feed: { title: 'CDATA & Title' } });
        expect(page).toMatchObject({ nextCursor: null, asOf: expect.any(String) });
    });

    test('list items carry firstSeenAt', async () => {
        const { page } = await readerWithItems();

        expect(typeof page.items[0]!.firstSeenAt).toBe('string');
    });

    test("GET /?feed=<id> → hasPictures on the feed's first page only; null after it and on All items", async () => {
        const { reader, page } = await readerWithItems();
        const feed = page.items[0]!.feed.id;
        // A later page (here an empty one); the feed's one item has a picture.
        const cursor = encodeCursor({ order: 'newest', sortAt: '2000-01-01T00:00:00.000000Z', id: SAMPLE_UUID });

        const first = (await (await reader.get(`/api/items?feed=${feed}`)).json()) as ItemListResponse;
        const later = (await (await reader.get(`/api/items?feed=${feed}&cursor=${cursor}`)).json()) as ItemListResponse;

        expect(first.hasPictures).toBe(true);
        expect(later.hasPictures).toBeNull();
        expect(page.hasPictures).toBeNull();
    });

    test('GET /counts → 200 with unread counts', async () => {
        const { reader, page } = await readerWithItems();

        const res = await reader.get('/api/items/counts');

        expect(res.status).toBe(200);
        expect(((await res.json()) as ItemCountsResponse).total).toEqual({ items: page.items.length, unread: page.items.length });
    });

    test('GET /:id → 200 with the full content', async () => {
        const { reader, page } = await readerWithItems();
        const id = page.items[0]!.id;

        const res = await reader.get(`/api/items/${id}`);

        expect(res.status).toBe(200);
        expect(((await res.json()) as ItemResponse).item).toMatchObject({ id, contentHtml: expect.any(String) });
    });

    test('GET /:shortId → the same item as GET /:id, with its neighbours; list rows carry shortId and feed.slug', async () => {
        const reader = await signUp(server.url);
        const posts = ['2026-01-02', '2026-01-01'].map((day) => `<item><guid>${day}</guid><title>Post ${day}</title><link>https://two.example/${day}</link><pubDate>${new Date(day).toUTCString()}</pubDate></item>`);

        upstream.serve('/two.xml', `<?xml version="1.0"?><rss version="2.0"><channel><title>Two Posts</title><link>https://two.example/</link>${posts.join('')}</channel></rss>`);
        await reader.send('POST', '/api/subscriptions', { url: `${upstream.url}/two.xml` });

        const [first, second] = ((await (await reader.get('/api/items')).json()) as ItemListResponse).items;

        expect(first).toMatchObject({ shortId: expect.stringMatching(/^[1-9A-HJ-NP-Za-km-z]{8}$/), feed: { slug: 'two-posts' } });

        const byShortId = (await (await reader.get(`/api/items/${second!.shortId}`)).json()) as ItemResponse;
        const byId = (await (await reader.get(`/api/items/${second!.id}`)).json()) as ItemResponse;

        expect(byShortId).toEqual(byId);
        expect(byShortId.newer).toMatchObject({ id: first!.id, shortId: first!.shortId, feed: { slug: 'two-posts' } });
    });

    test('GET /<look-alike short id> → 404 item_not_found, not a 500', async () => {
        const { reader } = await readerWithItems();
        const res = await reader.get('/api/items/0OIl0OIl');

        expect(res.status).toBe(404);
        expect(await res.json()).toMatchObject({ error: { code: 'item_not_found' } });
    });

    test('GET /:id?category=<id> → 200 with newer and older; feed and category together → 400', async () => {
        const { reader, page } = await readerWithItems();
        const id = page.items[0]!.id;

        const res = await reader.get(`/api/items/${id}?category=uncategorized`);
        const body = (await res.json()) as ItemResponse;
        const both = await reader.get(`/api/items/${id}?feed=${SAMPLE_UUID}&category=${SAMPLE_UUID}`);

        expect(res.status).toBe(200);
        expect(body).toMatchObject({ item: { id }, newer: null });
        expect(body).toHaveProperty('older');
        expect(both.status).toBe(400);
    });

    test("GET /:id with a feed or category that isn't the reader's → 404", async () => {
        const { reader, page } = await readerWithItems();
        const id = page.items[0]!.id;

        const feed = await reader.get(`/api/items/${id}?feed=${SAMPLE_UUID}`);
        const category = await reader.get(`/api/items/${id}?category=${SAMPLE_UUID}`);

        expect(feed.status).toBe(404);
        expect(await feed.json()).toMatchObject({ error: { code: 'feed_not_found' } });
        expect(category.status).toBe(404);
        expect(await category.json()).toMatchObject({ error: { code: 'category_not_found' } });
    });

    test('PUT /read → 200 with the ids it changed', async () => {
        const { reader, page } = await readerWithItems();
        const id = page.items[0]!.id;

        const res = await reader.send('PUT', '/api/items/read', { itemIds: [id], isRead: true });

        expect(res.status).toBe(200);
        expect(((await res.json()) as MarkItemsReadResponse).updated).toEqual([id]);
    });

    test('POST /mark-all-read → 200 with an undo, and POST /mark-all-read/undo with it → 200 with the counts back', async () => {
        const { reader, page } = await readerWithItems();

        const marked = await reader.send('POST', '/api/items/mark-all-read', { asOf: page.asOf });
        const { undo } = (await marked.json()) as MarkAllReadResponse;
        const undone = await reader.send('POST', '/api/items/mark-all-read/undo', undo);

        expect(marked.status).toBe(200);
        expect(undone.status).toBe(200);
        expect(((await undone.json()) as UndoMarkAllReadResponse).counts.feeds[0]?.unread).toBe(page.items.length);
    });

    test("an item from a feed the reader doesn't follow → 404 item_not_found", async () => {
        const { page } = await readerWithItems();
        const stranger = await signUp(server.url);

        const res = await stranger.get(`/api/items/${page.items[0]!.id}`);

        expect(res.status).toBe(404);
        expect(await res.json()).toMatchObject({ error: { code: 'item_not_found' } });
    });
});

describe('itemsRouter', () => {
    test('registers every fixed path before /:id, so "counts" or "read" is never read as an item id', () => {
        const paths = itemsRouter(server.db, passThrough).stack.flatMap((layer) => (layer.route ? [layer.route.path] : []));

        expect(paths).toEqual(['/', '/counts', '/read', '/mark-all-read', '/mark-all-read/undo', '/:id']);
    });
});
