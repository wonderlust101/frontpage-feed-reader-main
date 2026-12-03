// /api/auth/* over HTTP: Better Auth answers on the full path, before the app-wide JSON parser. What it does (codes,
// resets, cookies, rate limits) is in auth.service.test.ts.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { SITE_ORIGIN, startTestApp, type TestApp } from '../../helpers/test-app';

let server: TestApp;

beforeAll(async () => {
    server = await startTestApp();
});

afterAll(async () => {
    await server.close();
});

describe('/api/auth', () => {
    test('sign-up answers 200 with the new user and sets the session cookie', async () => {
        const res = await fetch(`${server.url}/api/auth/sign-up/email`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Origin: SITE_ORIGIN },
            body: JSON.stringify({ email: 'ada@example.com', password: 'correct horse battery staple', name: 'Ada' }),
        });

        expect(res.status).toBe(200);
        expect(((await res.json()) as { user: { email: string } }).user.email).toBe('ada@example.com');
        expect(res.headers.getSetCookie().some((cookie) => cookie.includes('session_token='))).toBe(true);
    });

    test('get-session answers null when signed out', async () => {
        const res = await fetch(`${server.url}/api/auth/get-session`);

        expect(res.status).toBe(200);
        expect(await res.json()).toBeNull();
    });
});
