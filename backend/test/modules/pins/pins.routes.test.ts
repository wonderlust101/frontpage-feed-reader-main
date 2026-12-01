// Tests run without a database, so nobody can be signed in: every route must answer 401 before reading the body.
// Signed-in behavior is in pins.service.test.ts.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { startTestServer } from '../../helpers/test-server';
import { SAMPLE_UUID } from '../../helpers/factories';

const UNAUTHORIZED = { error: { code: 'unauthorized', message: 'Sign in to continue', retryable: false } };
const PINS = { pins: [{ type: 'category', id: SAMPLE_UUID }] };

let server: Awaited<ReturnType<typeof startTestServer>>;

beforeAll(async () => {
    server = await startTestServer();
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
