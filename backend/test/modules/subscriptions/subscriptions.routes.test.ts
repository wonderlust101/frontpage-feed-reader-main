// /api/subscriptions over HTTP: signed out, every route answers 401 before reading the body or the id; signed in, each
// answers with its status, headers and body shape. What the services do is in subscriptions.service.test.ts,
// subscriptions.batch.test.ts and subscriptions.catalogue.test.ts.

import { afterAll, afterEach, beforeAll, describe, expect, mock, spyOn, test } from 'bun:test';
import type { RequestHandler } from 'express';
import type {
    CategoryListResponse,
    FollowCatalogueResponse,
    RemoveSubscriptionsResponse,
    RestoreSubscriptionsResponse,
    SubscribeResponse,
    SubscriptionListResponse,
    SubscriptionResponse,
} from '@frontpage/shared';
import { env } from '../../../src/config/env';
import { starterFeeds } from '../../../src/db/schema';
import { hostLimiter } from '../../../src/modules/feeds/feeds.fetch';
import { subscriptionsRouter } from '../../../src/modules/subscriptions/subscriptions.routes';
import { startFeedServer } from '../../helpers/feed-server';
import { signUp, startTestApp, type ApiClient, type TestApp } from '../../helpers/test-app';
import { SAMPLE_UUID, newFeed } from '../../helpers/factories';

// Stands in for requireAuth where only the router's own layers matter.
const passThrough: RequestHandler = (_req, _res, next) => next();

const UNAUTHORIZED = { error: { code: 'unauthorized', message: 'Sign in to continue', retryable: false } };

let server: TestApp;
let upstream: ReturnType<typeof startFeedServer>;

beforeAll(async () => {
    server = await startTestApp();
    upstream = startFeedServer();
});

afterEach(() => {
    mock.restore();
});

afterAll(async () => {
    await upstream.stop();
    await server.close();
});

// Sends `method` to /api/subscriptions + `path` with an optional JSON body, signed out.
function send(method: string, path: string, body?: unknown) {
    return fetch(`${server.url}/api/subscriptions${path}`, {
        method,
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
}

describe('/api/subscriptions signed out', () => {
    test.each([
        ['GET', ''],
        ['POST', ''],
        ['PATCH', `/${SAMPLE_UUID}`],
        ['POST', `/${SAMPLE_UUID}/retry`],
        ['PUT', '/category'],
        ['POST', '/delete'],
        ['POST', '/restore'],
        ['POST', '/catalogue'],
    ])('%s %s → 401 unauthorized', async (method, path) => {
        const res = await send(method, path, method === 'GET' ? undefined : { url: 'https://a.test/feed', customTitle: 'A', ids: [SAMPLE_UUID], categoryId: null });

        expect(res.status).toBe(401);
        expect(await res.json()).toEqual(UNAUTHORIZED);
    });

    test('auth runs before validation: a bad body or id is still 401, not 400 or 404', async () => {
        expect((await send('POST', '', ['not', 'an', 'object'])).status).toBe(401);
        expect((await send('PATCH', '/not-a-uuid', {})).status).toBe(401);
        expect((await send('POST', '/not-a-uuid/retry')).status).toBe(401);
        expect((await send('PUT', '/category', { ids: 'nope' })).status).toBe(401);
        expect((await send('POST', '/delete', {})).status).toBe(401);
        expect((await send('POST', '/restore', { subscriptions: 'nope' })).status).toBe(401);
        expect((await send('POST', '/catalogue', { feedIds: 'nope' })).status).toBe(401);
    });

    test('a signed-out retry never reaches the rate limiter', async () => {
        for (let i = 0; i < 15; i++)
            expect((await send('POST', `/${SAMPLE_UUID}/retry`)).status).toBe(401);
    });

    test('a signed-out subscribe never reaches the feed server or the rate limiter', async () => {
        for (let i = 0; i < 35; i++)
            expect((await send('POST', '', { url: 'https://a.test/feed' })).status).toBe(401);
    });
});

// Signs up a new reader and subscribes them to the fake server's feed; returns the client and the new subscription.
async function readerWithSubscription(): Promise<{ reader: ApiClient; subscriptionId: string }> {
    const reader = await signUp(server.url);
    const res = await reader.send('POST', '/api/subscriptions', { url: `${upstream.url}/feed.xml` });
    const { subscription } = (await res.json()) as SubscriptionResponse;

    return { reader, subscriptionId: subscription.id };
}

describe('/api/subscriptions signed in', () => {
    test('POST / with a feed over the 5 MB download limit → 422 too_large, and nothing is followed', async () => {
        const reader = await signUp(server.url);

        const res = await reader.send('POST', '/api/subscriptions', { url: `${upstream.url}/zip-bomb` });

        expect(res.status).toBe(422);
        expect(await res.json()).toMatchObject({ error: { code: 'too_large', retryable: false } });
        expect(((await (await reader.get('/api/subscriptions')).json()) as SubscriptionListResponse).subscriptions).toEqual([]);
    });

    test('POST / → 201 with the subscription, and no Location (there\'s no GET for one subscription)', async () => {
        const reader = await signUp(server.url);

        const res = await reader.send('POST', '/api/subscriptions', { url: `${upstream.url}/feed.xml` });
        const { subscription, foundOn } = (await res.json()) as SubscribeResponse;

        expect(res.status).toBe(201);
        expect(res.headers.get('location')).toBeNull();
        expect(subscription).toMatchObject({ url: `${upstream.url}/feed.xml`, title: 'CDATA & Title', categoryId: null, lastError: null });
        expect(foundOn).toBeNull();
    });

    test('POST / for a feed already followed counts too: finding that out can take a download', async () => {
        const { reader } = await readerWithSubscription();
        const statuses: number[] = [];

        // The first of the 30 was the subscription itself.
        for (let i = 0; i < 30; i++)
            statuses.push((await reader.send('POST', '/api/subscriptions', { url: `${upstream.url}/feed.xml` })).status);

        expect(statuses).toEqual([...Array<number>(29).fill(409), 429]);
    });

    test('POST / lookups that fetched still count: the 31st in 10 minutes → 429 rate_limited with Retry-After', async () => {
        const reader = await signUp(server.url);

        for (let i = 0; i < 30; i++)
            expect((await reader.send('POST', '/api/subscriptions', { url: `${upstream.url}/gone` })).status).toBe(502);

        const res = await reader.send('POST', '/api/subscriptions', { url: `${upstream.url}/gone` });

        expect(res.status).toBe(429);
        expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
    });

    test('POST / with a web page → 201 with the feed it links to, and the page it was found on', async () => {
        const reader = await signUp(server.url);

        upstream.serve('/blog', '<!doctype html><html><head><link rel="alternate" type="application/rss+xml" href="/feed.xml"></head></html>', {
            headers: { 'Content-Type': 'text/html' },
        });

        const res = await reader.send('POST', '/api/subscriptions', { url: `${upstream.url}/blog` });

        expect(res.status).toBe(201);
        expect(await res.json()).toMatchObject({ subscription: { url: `${upstream.url}/feed.xml` }, foundOn: `${upstream.url}/blog` });
    });

    test('POST / whose search takes longer than three downloads may → 504 timeout, and nothing is followed', async () => {
        const reader = await signUp(server.url);
        const { acquire } = hostLimiter;

        spyOn(hostLimiter, 'acquire').mockImplementation(async (host, maxWaitMs, signal) => {
            await Bun.sleep(env.FEED_FETCH_TIMEOUT_MS * 3 + 50);

            return acquire(host, maxWaitMs, signal);
        });

        const res = await reader.send('POST', '/api/subscriptions', { url: `${upstream.url}/feed.xml?slow-search` });

        expect(res.status).toBe(504);
        expect(await res.json()).toMatchObject({ error: { code: 'timeout', message: 'Finding the feed took too long' } });
        expect(await (await reader.get('/api/subscriptions')).json()).toEqual({ subscriptions: [] });
    });

    test('POST / that the reader cancels → the download stops and nothing is followed', async () => {
        const reader = await signUp(server.url);
        const cancel = new AbortController();
        const acquire = hostLimiter.acquire;

        const waiting = Promise.withResolvers<void>();

        // Holds the download back 300 ms (under the tests' 500 ms fetch timeout), so the cancel lands while it waits.
        spyOn(hostLimiter, 'acquire').mockImplementation(async (host, maxWaitMs, signal) => {
            waiting.resolve();
            await Bun.sleep(300);

            return acquire(host, maxWaitMs, signal);
        });

        // A query string makes it a feed no earlier test stored, so it's downloaded, not reused.
        const subscribing = reader.send('POST', '/api/subscriptions', { url: `${upstream.url}/feed.xml?cancelled` }, cancel.signal).catch(() => 'cancelled');

        await waiting.promise;
        cancel.abort();

        expect(await subscribing).toBe('cancelled');
        // Wait past the hold, so a subscribe that kept going would have been saved by now.
        await Bun.sleep(500);
        expect(await (await reader.get('/api/subscriptions')).json()).toEqual({ subscriptions: [] });
    });

    test('POST / for a feed already followed → 409 already_subscribed pointing at the subscription', async () => {
        const { reader, subscriptionId } = await readerWithSubscription();

        const res = await reader.send('POST', '/api/subscriptions', { url: `${upstream.url}/feed.xml` });

        expect(res.status).toBe(409);
        expect(await res.json()).toMatchObject({ error: { code: 'already_subscribed', subscriptionId } });
    });

    test('GET / → 200 with the reader\'s subscriptions', async () => {
        const { reader, subscriptionId } = await readerWithSubscription();

        const res = await reader.get('/api/subscriptions');
        const { subscriptions } = (await res.json()) as SubscriptionListResponse;

        expect(res.status).toBe(200);
        expect(subscriptions.map((subscription) => subscription.id)).toEqual([subscriptionId]);
    });

    test('PATCH /:id → 200 with the new custom title', async () => {
        const { reader, subscriptionId } = await readerWithSubscription();

        const res = await reader.send('PATCH', `/api/subscriptions/${subscriptionId}`, { customTitle: 'Mine' });

        expect(res.status).toBe(200);
        expect(((await res.json()) as SubscriptionResponse).subscription).toMatchObject({ id: subscriptionId, title: 'Mine', customTitle: 'Mine' });
    });

    test('PATCH /:id layout → 200 with the layout, null clears it, an unknown layout → 400', async () => {
        const { reader, subscriptionId } = await readerWithSubscription();
        const patch = (layout: unknown) => reader.send('PATCH', `/api/subscriptions/${subscriptionId}`, { layout });

        const set = await patch('cards');

        expect(set.status).toBe(200);
        expect(((await set.json()) as SubscriptionResponse).subscription.layout).toBe('cards');

        const cleared = await patch(null);

        expect(cleared.status).toBe(200);
        expect(((await cleared.json()) as SubscriptionResponse).subscription.layout).toBeNull();
        expect((await patch('grid')).status).toBe(400);
    });

    test('moving a feed keeps its layout, through PUT /category and through PATCH categoryId', async () => {
        const { reader, subscriptionId } = await readerWithSubscription();
        const categoryId = ((await (await reader.send('POST', '/api/categories', { name: 'Design' })).json()) as { category: { id: string } }).category.id;
        const layoutNow = async () => ((await (await reader.get('/api/subscriptions')).json()) as SubscriptionListResponse).subscriptions[0];

        await reader.send('PATCH', `/api/subscriptions/${subscriptionId}`, { layout: 'media' });
        await reader.send('PUT', '/api/subscriptions/category', { ids: [subscriptionId], categoryId });

        expect(await layoutNow()).toMatchObject({ categoryId, layout: 'media' });

        await reader.send('PATCH', `/api/subscriptions/${subscriptionId}`, { categoryId: null });

        expect(await layoutNow()).toMatchObject({ categoryId: null, layout: 'media' });
    });

    test('PUT /layout → 200 with the ids it changed; an unknown layout or no ids → 400', async () => {
        const { reader, subscriptionId } = await readerWithSubscription();
        const put = (body: object) => reader.send('PUT', '/api/subscriptions/layout', body);
        const res = await put({ ids: [subscriptionId], layout: 'media' });

        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ updated: [subscriptionId] });
        expect((await put({ ids: [subscriptionId], layout: 'mosaic' })).status).toBe(400);
        expect((await put({ ids: [], layout: 'media' })).status).toBe(400);
        expect((await put({ ids: [subscriptionId] })).status).toBe(400);
    });

    test('PUT /category → 204 with no body', async () => {
        const { reader, subscriptionId } = await readerWithSubscription();

        const res = await reader.send('PUT', '/api/subscriptions/category', { ids: [subscriptionId], categoryId: null });

        expect(res.status).toBe(204);
        expect(await res.text()).toBe('');
    });

    test('POST /:id/retry → 200 with the subscription', async () => {
        const { reader, subscriptionId } = await readerWithSubscription();

        const res = await reader.send('POST', `/api/subscriptions/${subscriptionId}/retry`);

        expect(res.status).toBe(200);
        expect(((await res.json()) as SubscriptionResponse).subscription.id).toBe(subscriptionId);
    });

    test('the 11th retry in 10 minutes → 429 rate_limited with Retry-After and X-Retry-After', async () => {
        const { reader, subscriptionId } = await readerWithSubscription();

        for (let i = 0; i < 10; i++)
            expect((await reader.send('POST', `/api/subscriptions/${subscriptionId}/retry`)).status).toBe(200);

        const res = await reader.send('POST', `/api/subscriptions/${subscriptionId}/retry`);

        expect(res.status).toBe(429);
        expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
        expect(res.headers.get('x-retry-after')).toBe(res.headers.get('retry-after'));
        expect(await res.json()).toMatchObject({ error: { code: 'rate_limited', retryable: true } });
    });

    test('POST /delete → 200 with an undo, and POST /restore with it → 200 with the subscription back', async () => {
        const { reader, subscriptionId } = await readerWithSubscription();

        const removed = await reader.send('POST', '/api/subscriptions/delete', { ids: [subscriptionId] });
        const { undo } = (await removed.json()) as RemoveSubscriptionsResponse;

        expect(((await (await reader.get('/api/subscriptions')).json()) as SubscriptionListResponse).subscriptions).toEqual([]);

        const restored = await reader.send('POST', '/api/subscriptions/restore', undo);

        expect(removed.status).toBe(200);
        expect(restored.status).toBe(200);
        expect(((await restored.json()) as RestoreSubscriptionsResponse).subscriptions.map((subscription) => subscription.id)).toEqual([subscriptionId]);
    });

    test('DELETE /:id doesn\'t exist (404 not_found): POST /delete with one id is the one way to unsubscribe', async () => {
        const { reader, subscriptionId } = await readerWithSubscription();

        const res = await reader.send('DELETE', `/api/subscriptions/${subscriptionId}`);

        expect(res.status).toBe(404);
        expect(await res.json()).toMatchObject({ error: { code: 'not_found' } });
        expect(((await (await reader.get('/api/subscriptions')).json()) as SubscriptionListResponse).subscriptions).toHaveLength(1);
    });

    test("another reader's subscription → 404 subscription_not_found", async () => {
        const { subscriptionId } = await readerWithSubscription();
        const stranger = await signUp(server.url);

        const res = await stranger.send('PATCH', `/api/subscriptions/${subscriptionId}`, { layout: 'cards' });

        expect(res.status).toBe(404);
        expect(await res.json()).toMatchObject({ error: { code: 'subscription_not_found' } });
    });
});

describe('POST /api/subscriptions/catalogue', () => {
    // A feed of the catalogue's Science that was never fetched, on the fake server.
    async function newCatalogueFeed(path: string): Promise<string> {
        const feedId = await newFeed(server.db, { url: `${upstream.url}${path}`, title: 'Quanta' });

        await server.db.insert(starterFeeds).values({ feedId, categoryId: 'science', title: 'Quanta', position: 0 });

        return feedId;
    }

    test('→ 200 with the subscriptions and the new categories, the same when repeated, and nothing is fetched', async () => {
        const reader = await signUp(server.url);
        const feedId = await newCatalogueFeed('/catalogue.xml');

        const res = await reader.send('POST', '/api/subscriptions/catalogue', { feedIds: [feedId] });
        const { subscriptions, newCategoryIds, newSubscriptionIds } = (await res.json()) as FollowCatalogueResponse;

        expect(res.status).toBe(200);
        expect(newCategoryIds).toHaveLength(1);
        expect(newSubscriptionIds).toEqual(subscriptions.map((subscription) => subscription.id));
        expect(subscriptions).toMatchObject([{ feedId, title: 'Quanta', categoryId: newCategoryIds[0] }]);

        const again = await reader.send('POST', '/api/subscriptions/catalogue', { feedIds: [feedId] });

        expect(again.status).toBe(200);
        expect(await again.json()).toEqual({ subscriptions, newCategoryIds: [], newSubscriptionIds: [] });
        expect(upstream.hits['/catalogue.xml']).toBeUndefined();
    });

    test.each([
        ['an empty list', []],
        ['201 ids', Array.from({ length: 201 }, () => crypto.randomUUID())],
        ["a text that isn't an id", ['quanta']],
    ])('%s → 400 bad_request', async (_what, feedIds) => {
        const reader = await signUp(server.url);
        const res = await reader.send('POST', '/api/subscriptions/catalogue', { feedIds });

        expect(res.status).toBe(400);
        expect(await res.json()).toMatchObject({ error: { code: 'bad_request' } });
    });

    test('undone through POST /delete with its newCategoryIds → the category goes too; more than 16 ids → 400', async () => {
        const reader = await signUp(server.url);
        const feedIds = [await newCatalogueFeed('/catalogue-undo.xml')];
        const followed = (await (await reader.send('POST', '/api/subscriptions/catalogue', { feedIds })).json()) as FollowCatalogueResponse;
        const undo = (emptyCategoryIds: string[]) =>
            reader.send('POST', '/api/subscriptions/delete', { ids: followed.subscriptions.map((subscription) => subscription.id), emptyCategoryIds });

        expect((await undo(Array.from({ length: 17 }, () => crypto.randomUUID()))).status).toBe(400);
        expect((await undo(followed.newCategoryIds)).status).toBe(200);
        expect((await (await reader.get('/api/categories')).json()) as CategoryListResponse).toMatchObject({ categories: [], feeds: [] });
    });

    test('a feed outside the catalogue → 404 feed_not_found', async () => {
        const reader = await signUp(server.url);
        const res = await reader.send('POST', '/api/subscriptions/catalogue', { feedIds: [await newFeed(server.db)] });

        expect(res.status).toBe(404);
        expect(await res.json()).toMatchObject({ error: { code: 'feed_not_found' } });
    });

    test('the 121st call in 10 minutes → 429 rate_limited with Retry-After; another reader is not held back', async () => {
        const [reader, other] = [await signUp(server.url), await signUp(server.url)];
        const feedIds = [await newCatalogueFeed('/catalogue-limit.xml')];

        for (let i = 0; i < 120; i++)
            expect((await reader.send('POST', '/api/subscriptions/catalogue', { feedIds })).status).toBe(200);

        const res = await reader.send('POST', '/api/subscriptions/catalogue', { feedIds });

        expect(res.status).toBe(429);
        expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
        expect(await res.json()).toMatchObject({ error: { code: 'rate_limited' } });
        expect((await other.send('POST', '/api/subscriptions/catalogue', { feedIds })).status).toBe(200);
    });
});

describe('subscriptionsRouter', () => {
    test('registers every fixed path before /:id, so "catalogue", "category", "layout", "delete" or "restore" is never read as a subscription id', () => {
        const paths = subscriptionsRouter(server.db, passThrough).stack.flatMap((layer) => (layer.route ? [layer.route.path] : []));

        expect(paths).toEqual(['/', '/', '/catalogue', '/category', '/layout', '/delete', '/restore', '/:id', '/:id/retry']);
    });
});
