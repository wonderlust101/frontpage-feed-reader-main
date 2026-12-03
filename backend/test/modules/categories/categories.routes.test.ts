// /api/categories over HTTP. Signed out, every route must answer 401 before reading the body or the id. What the
// service does is in categories.service.test.ts and categories.list.test.ts.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import type { RequestHandler } from 'express';
import { categoriesRouter } from '../../../src/modules/categories/categories.routes';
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

// Sends `method` to /api/categories + `path` with an optional JSON body, signed out.
function send(method: string, path: string, body?: unknown) {
    return fetch(`${server.url}/api/categories${path}`, {
        method,
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
}

describe('/api/categories signed out', () => {
    test.each([
        ['GET', '', undefined],
        ['GET', `/${SAMPLE_UUID}`, undefined],
        ['POST', '', { name: 'Design' }],
        ['PATCH', `/${SAMPLE_UUID}`, { name: 'Design' }],
        ['DELETE', `/${SAMPLE_UUID}`, undefined],
        ['PUT', '/order', { ids: [SAMPLE_UUID] }],
        ['POST', '/delete', { ids: [SAMPLE_UUID] }],
        ['POST', '/restore', { deleted: [{ category: { id: SAMPLE_UUID, name: 'Design', color: null, position: 0 }, feedIds: [] }] }],
    ])('%s %s → 401 unauthorized', async (method, path, body) => {
        const res = await send(method, path, body);

        expect(res.status).toBe(401);
        expect(await res.json()).toEqual(UNAUTHORIZED);
    });

    test('auth runs before validation: a bad body or id is still 401, not 400 or 404', async () => {
        expect((await send('POST', '', ['not', 'an', 'object'])).status).toBe(401);
        expect((await send('GET', '/not-a-uuid')).status).toBe(401);
        expect((await send('PATCH', '/not-a-uuid', {})).status).toBe(401);
        expect((await send('DELETE', '/not-a-uuid')).status).toBe(401);
        expect((await send('PUT', '/order', { ids: 'nope' })).status).toBe(401);
        expect((await send('POST', '/delete', { ids: 'nope' })).status).toBe(401);
        expect((await send('POST', '/restore', {})).status).toBe(401);
    });
});

describe('categoriesRouter', () => {
    test('registers every fixed path before /:id, so "order", "delete" or "restore" is never read as a category id', () => {
        const paths = categoriesRouter(server.db, passThrough).stack.flatMap((layer) => (layer.route ? [layer.route.path] : []));

        expect(paths).toEqual(['/', '/', '/order', '/delete', '/restore', '/:id', '/:id', '/:id']);
    });
});
