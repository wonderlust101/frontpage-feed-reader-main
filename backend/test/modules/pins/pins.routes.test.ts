// /api/pins over HTTP: signed out, every route answers 401 before reading the body; signed in, each answers 204. What
// the service does is in pins.service.test.ts.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import type { CategoryListResponse, CategoryResponse } from '@frontpage/shared';
import { signUp, startTestApp, type TestApp } from '../../helpers/test-app';
import { SAMPLE_UUID } from '../../helpers/factories';

const UNAUTHORIZED = { error: { code: 'unauthorized', message: 'Sign in to continue', retryable: false } };
const PINS = { pins: [{ type: 'category', id: SAMPLE_UUID }] };

let server: TestApp;

beforeAll(async () => {
    server = await startTestApp();
});

afterAll(async () => {
    await server.close();
});

describe('/api/pins signed out', () => {
    test.each([
        ['POST', '', PINS],
        ['POST', '/delete', PINS],
        ['PUT', '/order', PINS],
        // A malformed body still gets 401 first: sign-in is checked before the body.
        ['POST', '', { pins: 'nope' }],
    ])('%s /api/pins%s answers 401', async (method, path, body) => {
        const res = await fetch(`${server.url}/api/pins${path}`, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });

        expect(res.status).toBe(401);
        expect(await res.json()).toEqual(UNAUTHORIZED);
    });
});

describe('/api/pins signed in', () => {
    test('POST / → 204, PUT /order → 204, POST /delete → 204, and the category shows its pin in between', async () => {
        const reader = await signUp(server.url);
        const created = await reader.send('POST', '/api/categories', { name: 'Design' });
        const pins = { pins: [{ type: 'category', id: ((await created.json()) as CategoryResponse).category.id }] };

        const pinned = await reader.send('POST', '/api/pins', pins);
        const listed = (await (await reader.get('/api/categories')).json()) as CategoryListResponse;
        const reordered = await reader.send('PUT', '/api/pins/order', pins);
        const unpinned = await reader.send('POST', '/api/pins/delete', pins);

        expect([pinned.status, reordered.status, unpinned.status]).toEqual([204, 204, 204]);
        expect(listed.categories[0]?.pinPosition).toBe(0);
        expect(await unpinned.text()).toBe('');
    });

    test("another reader's category → 404 category_not_found", async () => {
        const owner = await signUp(server.url);
        const created = await owner.send('POST', '/api/categories', { name: 'Design' });
        const stranger = await signUp(server.url);

        const res = await stranger.send('POST', '/api/pins', { pins: [{ type: 'category', id: ((await created.json()) as CategoryResponse).category.id }] });

        expect(res.status).toBe(404);
        expect(await res.json()).toMatchObject({ error: { code: 'category_not_found' } });
    });
});
