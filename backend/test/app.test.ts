// App-wide middleware (security headers, CORS, JSON 404, error handler, body limits). Route-specific tests live under modules/.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { MAX_CATEGORIES, MAX_CATEGORY_NAME_LENGTH, MAX_CUSTOM_TITLE_LENGTH, MAX_SUBSCRIPTIONS, MAX_UNDO_ENTRIES } from '@frontpage/shared';
import { SITE_ORIGIN, signUp, startTestApp, type TestApp } from './helpers/test-app';

const MICROSECOND_TIME = '2026-11-30T10:00:00.123456Z';

// JSON writes a control character as \u0001: 6 bytes, the most one character of a name or title can take.
const WIDEST_CHARACTER = '\u0001';

let server: TestApp;

beforeAll(async () => {
    server = await startTestApp();
});

afterAll(async () => {
    await server.close();
});

// Posts `body` signed out. The JSON parser runs before sign-in is checked, so 401 means the body was small enough.
function postSignedOut(path: string, body: unknown) {
    return fetch(`${server.url}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}

function uuids(count: number): string[] {
    return Array.from({ length: count }, () => crypto.randomUUID());
}

// The biggest valid undo each route can get: every list at its cap, every text at its widest.
function largestReadUndo() {
    return {
        asOf: MICROSECOND_TIME,
        cutoffs: uuids(MAX_UNDO_ENTRIES).map((feedId) => ({ feedId, readCutoff: MICROSECOND_TIME })),
        marks: uuids(MAX_UNDO_ENTRIES).map((itemId) => ({ itemId, isRead: true })),
    };
}

function largestCategoriesUndo() {
    const feedsEach = MAX_SUBSCRIPTIONS / MAX_CATEGORIES;

    return {
        deleted: uuids(MAX_CATEGORIES).map((id, position) => ({
            category: { id, name: WIDEST_CHARACTER.repeat(MAX_CATEGORY_NAME_LENGTH), color: 'tangerine', position },
            feedIds: uuids(feedsEach),
        })),
    };
}

function largestSubscriptionUndo() {
    return {
        subscriptions: uuids(MAX_UNDO_ENTRIES).map((id) => ({
            id,
            feedId: crypto.randomUUID(),
            customTitle: WIDEST_CHARACTER.repeat(MAX_CUSTOM_TITLE_LENGTH),
            categoryId: crypto.randomUUID(),
            readCutoff: MICROSECOND_TIME,
            createdAt: MICROSECOND_TIME,
        })),
        marks: uuids(MAX_UNDO_ENTRIES).map((itemId) => ({ itemId, isRead: true })),
    };
}

describe('CORS', () => {
    test('allows the configured frontend origin', async () => {
        const res = await fetch(`${server.url}/api/health`, {
            headers: { Origin: 'http://localhost:3000' },
        });

        expect(res.headers.get('access-control-allow-origin')).toBe('http://localhost:3000');
    });

    test('does not allow other origins', async () => {
        const res = await fetch(`${server.url}/api/health`, {
            headers: { Origin: 'https://evil.example' },
        });

        expect(res.headers.get('access-control-allow-origin')).toBeNull();
    });

    test('lets the site read Retry-After and X-Retry-After, so rate-limited forms can say how long to wait', async () => {
        const res = await fetch(`${server.url}/api/health`, {
            headers: { Origin: 'http://localhost:3000' },
        });

        expect(res.headers.get('access-control-expose-headers')).toBe('Retry-After,X-Retry-After');
    });

    test('answers the preflight for an auth POST with credentials allowed and a 2-hour cache', async () => {
        const res = await fetch(`${server.url}/api/auth/sign-in/email`, {
            method: 'OPTIONS',
            headers: { Origin: 'http://localhost:3000', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' },
        });

        expect(res.status).toBe(204);
        expect(res.headers.get('access-control-allow-credentials')).toBe('true');
        expect(res.headers.get('access-control-max-age')).toBe('7200');
    });
});

describe('security headers', () => {
    test('the API no longer says it runs Express', async () => {
        const res = await fetch(`${server.url}/api/health`);

        expect(res.headers.get('x-powered-by')).toBeNull();
    });

    test.each(['/api/health', '/api/auth/get-session', '/api/does-not-exist'])('%s gets nosniff, HSTS and a same-site resource policy', async (path) => {
        const res = await fetch(`${server.url}${path}`);

        expect(res.headers.get('x-content-type-options')).toBe('nosniff');
        expect(res.headers.get('strict-transport-security')).toContain('max-age=');
        expect(res.headers.get('cross-origin-resource-policy')).toBe('same-site');
    });

    test('the site can still read a signed-in reader\'s data cross-origin, with credentials', async () => {
        const reader = await signUp(server.url);

        const res = await reader.get('/api/categories');

        expect(res.status).toBe(200);
        expect(res.headers.get('access-control-allow-origin')).toBe(SITE_ORIGIN);
        expect(res.headers.get('access-control-allow-credentials')).toBe('true');
    });

    test('the site can still send a write: the preflight passes and the POST succeeds', async () => {
        const reader = await signUp(server.url);
        const preflight = await fetch(`${server.url}/api/categories`, {
            method: 'OPTIONS',
            headers: { Origin: SITE_ORIGIN, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' },
        });

        const res = await reader.send('POST', '/api/categories', { name: 'Design' });

        expect(preflight.status).toBe(204);
        expect(preflight.headers.get('access-control-allow-origin')).toBe(SITE_ORIGIN);
        expect(res.status).toBe(201);
        expect(res.headers.get('access-control-allow-origin')).toBe(SITE_ORIGIN);
    });
});

describe('error handling', () => {
    test('unknown routes return a JSON 404', async () => {
        const res = await fetch(`${server.url}/api/does-not-exist`);

        expect(res.status).toBe(404);
        expect(await res.json()).toEqual({
            error: { code: 'not_found', message: 'Not found', retryable: false },
        });
    });

    test('malformed JSON bodies return a JSON 400', async () => {
        const res = await fetch(`${server.url}/api/health`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{ not json',
        });

        expect(res.status).toBe(400);
        expect(await res.json()).toEqual({
            error: { code: 'invalid_json', message: 'The request body is not valid JSON', retryable: false },
        });
    });
});

describe('personal answers', () => {
    test.each(['/api/categories', '/api/devices', '/api/items', '/api/pins', '/api/preferences', '/api/subscriptions'])('%s tells browsers to keep no copy, signed in or out', async (path) => {
        const reader = await signUp(server.url);

        for (const res of [await fetch(`${server.url}${path}`), await reader.get(`${path}?reader=${reader.userId}`)])
            expect(res.headers.get('cache-control')).toBe('no-store');
    });
});

describe('body size limits', () => {
    test('the largest mark-all undo fits the default limit (reaches sign-in: 401, not 413)', async () => {
        expect((await postSignedOut('/api/items/mark-all-read/undo', largestReadUndo())).status).toBe(401);
    });

    test('the largest category undo, of every feed a reader can follow, fits the limit of its route', async () => {
        expect((await postSignedOut('/api/categories/restore', largestCategoriesUndo())).status).toBe(401);
    });

    test('the largest feed undo fits the larger limit of /api/subscriptions/restore', async () => {
        expect((await postSignedOut('/api/subscriptions/restore', largestSubscriptionUndo())).status).toBe(401);
    });

    test('only that route has the larger limit: the same body elsewhere → 413 payload_too_large', async () => {
        expect((await postSignedOut('/api/categories/restore', largestSubscriptionUndo())).status).toBe(413);

        const res = await postSignedOut('/api/categories/delete', largestSubscriptionUndo());

        expect(res.status).toBe(413);
        expect(await res.json()).toMatchObject({ error: { code: 'payload_too_large', message: 'The request body is larger than the 100 KB limit' } });
    });
});
