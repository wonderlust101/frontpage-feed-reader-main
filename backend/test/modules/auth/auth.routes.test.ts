// /api/auth/* over HTTP: Better Auth answers on the full path, before the app-wide JSON parser, and a crash (database
// down) reaches our error handler. What it does (codes, resets, cookies, rate limits) is in auth.service.test.ts.

import { connect } from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, test } from 'bun:test';
import { createApp } from '../../../src/app';
import { createAuth } from '../../../src/modules/auth/auth.service';
import { recordOutput, type RecordedOutput } from '../../helpers/output';
import { signIn, signUp, SITE_ORIGIN, startTestApp, type ApiClient, type TestApp } from '../../helpers/test-app';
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

const TRIES = 10;
const GUESS = { currentPassword: 'not the password', newPassword: 'a brand new password' };

// Password tries from the reader's own page, one after another.
async function guess(reader: ApiClient, times: number, path = '/api/auth/change-password', body: object = GUESS) {
    const responses: Response[] = [];

    for (let i = 0; i < times; i += 1)
        responses.push(await reader.send('POST', `${path}${path.includes('?') ? '&' : '?'}reader=${reader.userId}`, body));

    return responses;
}

// Other ways to write an /api/auth address, none of which may slip past the limit on it.
function otherSpellings(route: string) {
    const endings = ['/', '?x=1', '//', '/.', '%2F', ';x', '%00'].map((end) => `/api/auth/${route}${end}`);
    const encoded = `%${route.charCodeAt(0).toString(16)}${route.slice(1)}`;

    return [
        ...endings,
        `/API/AUTH/${route.toUpperCase()}`,
        `/api/auth/${encoded}`,
        `/api//auth/${route}`,
        `/api/auth//${route}`,
    ];
}

// A request written byte by byte: fetch would tidy these addresses before sending them. Answers with the status.
function rawStatus(method: 'GET' | 'POST', target: string, headers: Record<string, string> = {}, body = '') {
    const { hostname, port } = new URL(server.url);
    const lines = Object.entries({ Host: `${hostname}:${port}`, Connection: 'close', 'Content-Length': String(Buffer.byteLength(body)), ...headers });
    const request = `${method} ${target} HTTP/1.1\r\n${lines.map(([name, value]) => `${name}: ${value}\r\n`).join('')}\r\n${body}`;

    return new Promise<number>((resolve, reject) => {
        let response = '';
        const socket = connect(Number(port), hostname, () => socket.write(request));

        socket.on('data', (chunk) => (response += chunk));
        socket.on('end', () => resolve(Number(response.split(' ')[1])));
        socket.on('error', reject);
    });
}

// Every way found to make Better Auth read `route` where Express saw another path, past the sign-in check and the limit.
async function expectRewrittenAddressesRefused(reader: ApiClient, route: string, body: object) {
    const { host } = new URL(server.url);
    const attempts: [string, Record<string, string>?][] = [
        [`/api/auth/./${route}`],
        [`/api/auth/x/../${route}`],
        [`/api/auth/%2e/${route}`],
        [`/api/auth/x/%2e%2e/${route}`],
        [`/api/auth/.\\${route}`],
        [`/api/auth/x\\..\\${route}`],
        // The library builds the address from these two headers as well.
        ['/api/auth/ok', { Host: `${host}/api/auth/${route}?` }],
        ['/api/auth/ok', { 'X-Forwarded-Proto': `http://${host}/api/auth/${route}?` }],
    ];

    for (const [target, extra] of attempts) {
        const status = await rawStatus('POST', target, { Cookie: reader.cookie, Origin: SITE_ORIGIN, 'Content-Type': 'application/json', ...extra }, JSON.stringify(body));

        expect([target, extra, status]).toEqual([target, extra, 404]);
    }
}

describe('POST /api/auth/change-password', () => {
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
        const email = `${crypto.randomUUID()}@example.com`;
        const reader = await signUp(server.url, email);

        await guess(reader, TRIES);

        for (const path of otherSpellings('change-password')) {
            const [res] = await guess(reader, 1, path);

            expect([path, [404, 429].includes(res?.status ?? 0)]).toEqual([path, true]);
        }

        await expectRewrittenAddressesRefused(reader, 'change-password', { currentPassword: 'correct horse battery staple', newPassword: 'a brand new password' });
        // The password is still the old one.
        await signIn(server.url, email, 'After');
    });
});

describe('POST /api/auth/delete-user', () => {
    const PASSWORD = 'correct horse battery staple';
    const WRONG = { password: 'not the password' };
    const DELETE_PATH = '/api/auth/delete-user';

    const emailOf = async (reader: ApiClient) => ((await (await reader.get('/api/auth/get-session')).json()) as { user: { email: string } }).user.email;

    const deleteAccount = (reader: ApiClient, body: object = { password: PASSWORD }) => reader.send('POST', `${DELETE_PATH}?reader=${reader.userId}`, body);

    test('without the right password it deletes nothing, however recent the sign-in', async () => {
        const reader = await signUp(server.url);

        // Better Auth on its own takes no password from a sign-in under a day old, as this one is.
        for (const body of [{}, { password: '' }, WRONG, { token: 'x' }]) {
            const res = await deleteAccount(reader, body);

            expect([body, res.status, ((await res.json()) as { code?: string }).code]).toEqual([body, 400, 'INVALID_PASSWORD']);
        }

        expect((await reader.get('/api/categories')).status).toBe(200);
    });

    test('the right password deletes the account and clears the cookie', async () => {
        const reader = await signUp(server.url);
        const email = await emailOf(reader);
        const secondDevice = await signIn(server.url, email, 'Second device');
        const res = await deleteAccount(reader);

        expect(res.status).toBe(200);
        expect(res.headers.getSetCookie().find((cookie) => cookie.includes('session_token='))).toContain('Max-Age=0');
        await expect(signIn(server.url, email, 'After')).rejects.toThrow('sign-in answered 401');
        expect((await secondDevice.get('/api/categories')).status).toBe(401);
    });

    test('the same address can start again, empty', async () => {
        const reader = await signUp(server.url);
        const email = await emailOf(reader);

        expect((await reader.send('POST', '/api/categories', { name: 'News' })).status).toBe(201);
        expect((await deleteAccount(reader)).status).toBe(200);

        const again = await signUp(server.url, email);

        expect(await (await again.get('/api/categories')).json()).toMatchObject({ categories: [] });
    });

    test('shares its 10 tries with changing the password', async () => {
        const reader = await signUp(server.url);
        const other = await signUp(server.url);
        const changes = await guess(reader, 6);
        const deletes = await guess(reader, TRIES - 6, DELETE_PATH, WRONG);

        expect([...changes, ...deletes].map((res) => res.status)).toEqual(Array<number>(TRIES).fill(400));

        for (const res of [await deleteAccount(reader), ...(await guess(reader, 1))]) {
            expect(res.status).toBe(429);
            expect(Number(res.headers.get('X-Retry-After'))).toBeGreaterThan(290);
        }

        expect((await deleteAccount(other, WRONG)).status).toBe(400);
    });

    test('no other spelling of the address gets past the limit', async () => {
        const reader = await signUp(server.url);
        const email = await emailOf(reader);

        expect((await guess(reader, TRIES, DELETE_PATH, WRONG)).map((res) => res.status)).toEqual(Array<number>(TRIES).fill(400));

        for (const path of otherSpellings('delete-user')) {
            const [res] = await guess(reader, 1, path, { password: PASSWORD });

            expect([path, [404, 429].includes(res?.status ?? 0)]).toEqual([path, true]);
        }

        // No ?reader= on these: they would skip that check too.
        await expectRewrittenAddressesRefused(reader, 'delete-user', { password: PASSWORD });
        // The account is still there, and so is its password.
        await signIn(server.url, email, 'After');
    });

    test('an address the library cannot read is a 404, not a crash', async () => {
        expect(await rawStatus('GET', `${server.url}/api/auth/get-session`)).toBe(404);
    });

    test('deleting by emailed link is switched off', async () => {
        const reader = await signUp(server.url);

        expect((await reader.get('/api/auth/delete-user/callback?token=x')).status).toBe(404);
    });

    test('signed out, it answers 401 and deletes nothing', async () => {
        const reader = await signUp(server.url);
        const res = await fetch(`${server.url}${DELETE_PATH}?reader=${reader.userId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain', Origin: 'https://evil.example' },
            body: JSON.stringify({ password: PASSWORD }),
        });

        expect(res.status).toBe(401);
        expect((await reader.get('/api/categories')).status).toBe(200);
    });

    test('another site can’t delete it even with the cookie and the password', async () => {
        const reader = await signUp(server.url);
        const res = await fetch(`${server.url}${DELETE_PATH}?reader=${reader.userId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Cookie: reader.cookie, Origin: 'https://evil.example' },
            body: JSON.stringify({ password: PASSWORD }),
        });

        expect(res.status).toBe(403);
        expect((await reader.get('/api/categories')).status).toBe(200);
    });
});

// Another account signed in since, in another tab: the page still shows the first reader's name and email.
describe('a change from a page left open by another reader', () => {
    const PASSWORDS = { currentPassword: 'correct horse battery staple', newPassword: 'a brand new password', revokeOtherSessions: true };

    const nameOf = async (reader: ApiClient) => ((await (await reader.get('/api/auth/get-session')).json()) as { user: { name: string } } | null)?.user.name;

    test.each([
        ['update-user', { name: 'Eve' }],
        ['change-password', PASSWORDS],
        ['delete-user', { password: PASSWORDS.currentPassword }],
    ])('%s → 401, and nothing of the reader who is signed in changes', async (route, body) => {
        const reader = await signUp(server.url);
        const shown = await signUp(server.url);

        for (const query of [`?reader=${shown.userId}`, '', `?reader=${shown.userId}&reader=${reader.userId}`]) {
            const res = await reader.send('POST', `/api/auth/${route}${query}`, body);

            expect(res.status).toBe(401);
            expect(res.headers.getSetCookie()).toEqual([]);
        }

        expect(await nameOf(reader)).toBe('Ada');
        // The old password still works.
        expect((await reader.send('POST', `/api/auth/change-password?reader=${reader.userId}`, PASSWORDS)).status).toBe(200);
    });

    test('refusals use up none of the reader’s own tries', async () => {
        const reader = await signUp(server.url);
        const shown = await signUp(server.url);

        for (let i = 0; i <= TRIES; i += 1)
            expect((await reader.send('POST', `/api/auth/delete-user?reader=${shown.userId}`, { password: 'not the password' })).status).toBe(401);

        expect((await reader.send('POST', `/api/auth/delete-user?reader=${reader.userId}`, { password: 'not the password' })).status).toBe(400);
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
