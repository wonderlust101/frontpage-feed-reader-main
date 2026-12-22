// /api/auth/* over HTTP: Better Auth answers on the full path, before the app-wide JSON parser, and a crash (database
// down) reaches our error handler. What it does (codes, resets, cookies, rate limits) is in auth.service.test.ts.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test';
import { createApp } from '../../../src/app';
import { createAuth } from '../../../src/modules/auth/auth.service';
import { SITE_ORIGIN, startTestApp, type TestApp } from '../../helpers/test-app';
import { createTestDb } from '../../helpers/test-db';
import { startTestServer } from '../../helpers/test-server';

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

describe('with the database down', () => {
    let down: Awaited<ReturnType<typeof startTestServer>>;
    let printed: string[];

    beforeAll(async () => {
        const testDb = await createTestDb();

        down = await startTestServer(createApp({ db: testDb.db, auth: createAuth(testDb.db, async () => {}) }));
        await testDb.close();
    });

    beforeEach(() => {
        printed = [];

        for (const level of ['error', 'warn', 'info', 'log', 'debug'] satisfies (keyof Console)[])
            spyOn(console, level).mockImplementation((...args: unknown[]) => printed.push(args.map((arg) => Bun.inspect(arg)).join(' ')));
    });

    afterEach(() => {
        mock.restore();
    });

    afterAll(async () => {
        await down.close();
    });

    test('sign-in answers internal_error and prints no email', async () => {
        const res = await fetch(`${down.url}/api/auth/sign-in/email`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Origin: SITE_ORIGIN },
            body: JSON.stringify({ email: 'secret@example.com', password: 'whatever-123' }),
        });

        expect(res.status).toBe(500);
        expect(res.headers.get('content-type')).toContain('application/json');
        expect(await res.json()).toMatchObject({ error: { code: 'internal_error' } });
        expect(printed.join('\n')).not.toContain('secret@example.com');
        expect(printed.join('\n')).not.toContain('# SERVER_ERROR');
        expect(printed.join('\n')).not.toContain('Failed query');
    });
});
