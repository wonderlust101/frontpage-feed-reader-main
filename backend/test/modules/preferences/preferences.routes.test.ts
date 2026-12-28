// /api/preferences over HTTP: signed out, both routes answer 401; signed in, GET reads and PATCH saves the page layouts.
// What the service does is in preferences.service.test.ts.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import type { PreferencesResponse } from '@frontpage/shared';
import { signUp, startTestApp, type TestApp } from '../../helpers/test-app';

let server: TestApp;

beforeAll(async () => {
    server = await startTestApp();
});

afterAll(async () => {
    await server.close();
});

const DEFAULTS = { preferences: { layout: 'list', uncategorizedLayout: null, isLayoutPicked: false, seen: [] } };

describe('/api/preferences signed out', () => {
    test.each(['GET', 'PATCH'])('%s → 401 unauthorized', async (method) => {
        const res = await fetch(`${server.url}/api/preferences`, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: method === 'GET' ? undefined : JSON.stringify({ layout: 'cards' }),
        });

        expect(res.status).toBe(401);
        expect(await res.json()).toEqual({ error: { code: 'unauthorized', message: 'Sign in to continue', retryable: false } });
    });
});

describe('/api/preferences signed in', () => {
    test('GET → 200 with the defaults', async () => {
        const reader = await signUp(server.url);

        const res = await reader.get('/api/preferences');

        expect(res.status).toBe(200);
        expect(await res.json()).toEqual(DEFAULTS);
    });

    test('PATCH { layout } → 200, and a later GET gives it', async () => {
        const reader = await signUp(server.url);

        const res = await reader.send('PATCH', '/api/preferences', { layout: 'cards' });

        expect(res.status).toBe(200);
        expect(((await res.json()) as PreferencesResponse).preferences.layout).toBe('cards');
        expect(await (await reader.get('/api/preferences')).json()).toEqual({ preferences: { layout: 'cards', uncategorizedLayout: null, isLayoutPicked: true, seen: [] } });
    });

    test('PATCH { layout: "grid" } → 400 bad_request, and nothing is saved', async () => {
        const reader = await signUp(server.url);

        const res = await reader.send('PATCH', '/api/preferences', { layout: 'grid' });

        expect(res.status).toBe(400);
        expect(((await res.json()) as { error: { code: string } }).error.code).toBe('bad_request');
        expect(await (await reader.get('/api/preferences')).json()).toEqual(DEFAULTS);
    });

    test('PATCH { uncategorizedLayout: "media" } → 200, and a later GET gives it', async () => {
        const reader = await signUp(server.url);

        const res = await reader.send('PATCH', '/api/preferences', { uncategorizedLayout: 'media' });

        expect(res.status).toBe(200);
        expect(await (await reader.get('/api/preferences')).json()).toEqual({ preferences: { layout: 'list', uncategorizedLayout: 'media', isLayoutPicked: false, seen: [] } });
    });

    test('PATCH { uncategorizedLayout: "grid" } → 400 bad_request, and nothing is saved', async () => {
        const reader = await signUp(server.url);

        const res = await reader.send('PATCH', '/api/preferences', { uncategorizedLayout: 'grid' });

        expect(res.status).toBe(400);
        expect(((await res.json()) as { error: { code: string } }).error.code).toBe('bad_request');
        expect(await (await reader.get('/api/preferences')).json()).toEqual(DEFAULTS);
    });

    test('PATCH { seen } → 200, and a later GET gives it with no layout picked', async () => {
        const reader = await signUp(server.url);

        const res = await reader.send('PATCH', '/api/preferences', { seen: ['welcome', 'welcome'] });

        expect(res.status).toBe(200);
        expect(await (await reader.get('/api/preferences')).json()).toEqual({ preferences: { ...DEFAULTS.preferences, seen: ['welcome'] } });
    });

    test('PATCH { seen: ["tour-guide"] } → 400 bad_request, and nothing is saved', async () => {
        const reader = await signUp(server.url);

        const res = await reader.send('PATCH', '/api/preferences', { seen: ['tour-guide'] });

        expect(res.status).toBe(400);
        expect(((await res.json()) as { error: { code: string } }).error.code).toBe('bad_request');
        expect(await (await reader.get('/api/preferences')).json()).toEqual(DEFAULTS);
    });

    test('PATCH {} → 400', async () => {
        const reader = await signUp(server.url);

        expect((await reader.send('PATCH', '/api/preferences', {})).status).toBe(400);
    });
});
