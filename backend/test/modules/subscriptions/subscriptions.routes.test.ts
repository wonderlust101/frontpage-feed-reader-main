// /api/subscriptions over HTTP: signed out, every route answers 401 before reading the body or the id; signed in, each
// answers with its status, headers and body shape. What the services do is in subscriptions.service.test.ts and
// subscriptions.batch.test.ts.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import type { RequestHandler } from 'express';
import type { RemoveSubscriptionsResponse, RestoreSubscriptionsResponse, SubscriptionListResponse, SubscriptionResponse } from '@frontpage/shared';
import { subscriptionsRouter } from '../../../src/modules/subscriptions/subscriptions.routes';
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
        const { subscription } = (await res.json()) as SubscriptionResponse;

        expect(res.status).toBe(201);
        expect(res.headers.get('location')).toBeNull();
        expect(subscription).toMatchObject({ url: `${upstream.url}/feed.xml`, title: 'CDATA & Title', categoryId: null, lastError: null });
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

        const res = await stranger.send('PATCH', `/api/subscriptions/${subscriptionId}`, { customTitle: 'Mine' });

        expect(res.status).toBe(404);
        expect(await res.json()).toMatchObject({ error: { code: 'subscription_not_found' } });
    });
});

describe('subscriptionsRouter', () => {
    test('registers every fixed path before /:id, so "category", "delete" or "restore" is never read as a subscription id', () => {
        const paths = subscriptionsRouter(server.db, passThrough).stack.flatMap((layer) => (layer.route ? [layer.route.path] : []));

        expect(paths).toEqual(['/', '/', '/category', '/delete', '/restore', '/:id', '/:id/retry']);
    });
});
