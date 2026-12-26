// /api/auth/* over HTTP: Better Auth answers on the full path, before the app-wide JSON parser, and a crash (database
// down) reaches our error handler. What it does (codes, resets, cookies, rate limits) is in auth.service.test.ts.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, test } from 'bun:test';
import { createApp } from '../../../src/app';
import { createAuth } from '../../../src/modules/auth/auth.service';
import { recordOutput, type RecordedOutput } from '../../helpers/output';
import { signUp, SITE_ORIGIN, startTestApp, type ApiClient, type TestApp } from '../../helpers/test-app';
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

describe('POST /api/auth/change-password', () => {
    const TRIES = 10;
    const GUESS = { currentPassword: 'not the password', newPassword: 'a brand new password' };

    async function guess(reader: ApiClient, times: number, path = '/api/auth/change-password') {
        const responses: Response[] = [];

        for (let i = 0; i < times; i += 1)
            responses.push(await reader.send('POST', `${path}${path.includes('?') ? '&' : '?'}reader=${reader.userId}`, GUESS));

        return responses;
    }

    test('a reader gets 10 tries at the current password in 5 minutes, then a 429 with the wait; others keep theirs', async () => {
        const reader = await signUp(server.url);
        const other = await signUp(server.url);
        const responses = await guess(reader, TRIES + 1);

        expect(responses.map((res) => res.status)).toEqual([...Array<number>(TRIES).fill(400), 429]);
        expect(Number(responses.at(-1)?.headers.get('X-Retry-After'))).toBeGreaterThan(290);
        expect((await guess(other, 1))[0]?.status).toBe(400);
    });

    test('tries without the reader’s session, as another site’s arrive, are refused and never use up theirs', async () => {
        const reader = await signUp(server.url);
        const forged = await Promise.all(
            Array.from({ length: TRIES + 2 }, () => fetch(`${server.url}/api/auth/change-password`, { method: 'POST', headers: { 'Content-Type': 'text/plain', Origin: 'https://evil.example' }, body: JSON.stringify(GUESS) })),
        );

        expect(new Set(forged.map((res) => res.status))).toEqual(new Set([401]));
        expect((await guess(reader, 1))[0]?.status).toBe(400);
    });

    test('no other spelling of the address gets past the limit', async () => {
        const reader = await signUp(server.url);

        await guess(reader, TRIES);

        const spellings = ['/', '?x=1', '//', '/.', '%2F', ';x', '%00'].map((end) => `/api/auth/change-password${end}`);
        const others = ['/API/AUTH/CHANGE-PASSWORD', '/api/auth/%63hange-password', '/api//auth/change-password', '/api/auth//change-password', '/api/auth/./change-password', '/api/auth/x/../change-password'];

        for (const path of [...spellings, ...others]) {
            const [res] = await guess(reader, 1, path);

            expect([path, [404, 429].includes(res?.status ?? 0)]).toEqual([path, true]);
        }
    });
});

// Another account signed in since, in another tab: the page still shows the first reader's name and email.
describe('a change from a page left open by another reader', () => {
    const PASSWORDS = { currentPassword: 'correct horse battery staple', newPassword: 'a brand new password', revokeOtherSessions: true };

    const nameOf = async (reader: ApiClient) => ((await (await reader.get('/api/auth/get-session')).json()) as { user: { name: string } } | null)?.user.name;

    test.each([
        ['update-user', { name: 'Eve' }],
        ['change-password', PASSWORDS],
    ])('%s → 401, and nothing of the reader who is signed in changes', async (route, body) => {
        const reader = await signUp(server.url);
        const shown = await signUp(server.url);

        for (const query of [`?reader=${shown.userId}`, '', `?reader=${shown.userId}&reader=${reader.userId}`]) {
            const res = await reader.send('POST', `/api/auth/${route}${query}`, body);

            expect(res.status).toBe(401);
            expect(res.headers.getSetCookie()).toEqual([]);
        }

        expect(await nameOf(reader)).toBe('Ada');
        // The old password still works, and the refusals used up none of the reader's own tries.
        expect((await reader.send('POST', `/api/auth/change-password?reader=${reader.userId}`, PASSWORDS)).status).toBe(200);
    });

    test('from the reader’s own page the name is saved', async () => {
        const reader = await signUp(server.url);

        expect((await reader.send('POST', `/api/auth/update-user?reader=${reader.userId}`, { name: 'Ada King' })).status).toBe(200);
        expect(await nameOf(reader)).toBe('Ada King');
    });
});

describe('with the database down', () => {
    let down: Awaited<ReturnType<typeof startTestServer>>;
    let output: RecordedOutput;

    beforeAll(async () => {
        const testDb = await createTestDb();

        down = await startTestServer(createApp({ db: testDb.db, auth: createAuth(testDb.db, async () => {}) }));
        await testDb.close();
    });

    beforeEach(() => {
        output = recordOutput();
    });

    afterEach(() => {
        mock.restore();
    });

    afterAll(async () => {
        await down.close();
    });

    test('sign-in answers internal_error, logs no email, and prints nothing straight to the console', async () => {
        const res = await fetch(`${down.url}/api/auth/sign-in/email`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Origin: SITE_ORIGIN },
            body: JSON.stringify({ email: 'secret@example.com', password: 'whatever-123' }),
        });

        expect(res.status).toBe(500);
        expect(res.headers.get('content-type')).toContain('application/json');
        expect(await res.json()).toMatchObject({ error: { code: 'internal_error' } });
        expect(output.printed).toEqual([]);
        expect(output.logged.join('\n')).toContain('Request failed');
        expect(output.logged.join('\n')).not.toContain('secret@example.com');
        expect(output.logged.join('\n')).not.toContain('Failed query');
    });
});
