// /api/subscriptions over HTTP. Signed out, every route must answer 401 before reading the body or the id. What the
// services do is in subscriptions.service.test.ts and subscriptions.batch.test.ts.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import type { RequestHandler } from 'express';
import { subscriptionsRouter } from '../../../src/modules/subscriptions/subscriptions.routes';
import { startTestApp, type TestApp } from '../../helpers/test-app';
import { SAMPLE_UUID } from '../../helpers/factories';

// Stands in for requireAuth where only the router's own layers matter.
const passThrough: RequestHandler = (_req, _res, next) => next();

const UNAUTHORIZED = { error: { code: 'unauthorized', message: 'Sign in to continue', retryable: false } };

let server: TestApp;

beforeAll(async () => {
    server = await startTestApp();
});

afterAll(async () => {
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
        ['DELETE', `/${SAMPLE_UUID}`],
        ['POST', `/${SAMPLE_UUID}/retry`],
        ['PUT', '/category'],
        ['POST', '/delete'],
        ['POST', '/restore'],
    ])('%s %s → 401 unauthorized', async (method, path) => {
        const res = await send(method, path, method === 'GET' || method === 'DELETE' ? undefined : { url: 'https://a.test/feed', customTitle: 'A', ids: [SAMPLE_UUID], categoryId: null });

        expect(res.status).toBe(401);
        expect(await res.json()).toEqual(UNAUTHORIZED);
    });

    test('auth runs before validation: a bad body or id is still 401, not 400 or 404', async () => {
        expect((await send('POST', '', ['not', 'an', 'object'])).status).toBe(401);
        expect((await send('PATCH', '/not-a-uuid', {})).status).toBe(401);
        expect((await send('DELETE', '/not-a-uuid')).status).toBe(401);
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

describe('subscriptionsRouter', () => {
    test('registers every fixed path before /:id, so "category", "delete" or "restore" is never read as a subscription id', () => {
        const paths = subscriptionsRouter(server.db, passThrough).stack.flatMap((layer) => (layer.route ? [layer.route.path] : []));

        expect(paths).toEqual(['/', '/', '/category', '/delete', '/restore', '/:id', '/:id', '/:id/retry']);
    });
});
