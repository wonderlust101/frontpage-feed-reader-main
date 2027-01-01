// The second key of a sign-in, over HTTP. The site's page deletes it to sign out without a connection, so the session
// cookie left behind must open nothing, however it is sent.

import { pageKeyCookie } from '@frontpage/shared';
import { afterAll, afterEach, beforeAll, describe, expect, setSystemTime, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import type { Email } from '../../../src/lib/email';
import { sessions, users } from '../../../src/modules/auth/auth.schema';
import { newVisitor, SITE_ORIGIN, startTestApp, type TestApp } from '../../helpers/test-app';

const SESSION_COOKIE = 'better-auth.session_token';
const PAGE_KEY_COOKIE = pageKeyCookie();
const PASSWORD = 'correct horse battery staple';
const NEW_PASSWORD = 'a password of my own';
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

let server: TestApp;
const sentEmails: Email[] = [];

beforeAll(async () => {
    server = await startTestApp(async (email) => {
        sentEmails.push(email);
    });
});

afterEach(() => {
    setSystemTime();
});

afterAll(async () => {
    await server.close();
});

// A browser: it keeps the cookies it is given, forgets the ended ones, and sends the rest back.
function newBrowser() {
    const jar = new Map<string, string>();
    const ip = newVisitor();

    async function request(method: string, path: string, body?: object) {
        const cookie = [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
        const res = await fetch(`${server.url}${path}`, {
            method,
            headers: { 'Content-Type': 'application/json', Origin: SITE_ORIGIN, Cookie: cookie, 'X-Real-IP': ip },
            body: body && JSON.stringify(body),
        });

        for (const setCookie of res.headers.getSetCookie()) {
            const [, name, value] = setCookie.match(/^([^=]+)=([^;]*)/)!;

            if (setCookie.includes('Max-Age=0'))
                jar.delete(name!);
            else
                jar.set(name!, value!);
        }

        return res;
    }

    return {
        jar,
        get: (path: string) => request('GET', path),
        post: (path: string, body: object = {}) => request('POST', `/api/auth/${path}`, body),
        isSignedIn: async () => (await request('GET', '/api/categories')).status === 200,
    };
}

async function signedUp() {
    const browser = newBrowser();
    const email = `${crypto.randomUUID()}@example.com`;
    const res = await browser.post('sign-up/email', { email, password: PASSWORD, name: 'Ada' });
    const { user } = (await res.json()) as { user: { id: string } };

    return { browser, email, id: user.id, res };
}

const sessionCount = async (userId: string) => (await server.db.select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, userId))).length;

const later = (ms: number) => setSystemTime(new Date(Date.now() + ms));

const codeTo = (email: string) => sentEmails.filter(({ to }) => to === email).at(-1)?.text.match(/\b\d{6}\b/)?.[0];

describe('a sign-in gives two keys', () => {
    test('the page can delete the second one, and it lives exactly as long as the first', async () => {
        const { res } = await signedUp();
        const [session, pageKey] = [SESSION_COOKIE, PAGE_KEY_COOKIE].map((name) => res.headers.getSetCookie().find((cookie) => cookie.startsWith(`${name}=`))?.split('; ').slice(1).sort());

        expect(session).toContain('HttpOnly');
        expect(pageKey).toEqual(session!.filter((attribute) => attribute !== 'HttpOnly'));
    });

    test('signing in, changing the password and confirming the email each give a pair that fits', async () => {
        const { browser, email } = await signedUp();
        const phone = newBrowser();
        const keys = new Set([browser.jar.get(PAGE_KEY_COOKIE)]);

        expect((await phone.post('sign-in/email', { email, password: PASSWORD })).status).toBe(200);
        expect(await phone.isSignedIn()).toBe(true);
        keys.add(phone.jar.get(PAGE_KEY_COOKIE));

        expect((await browser.post('email-otp/verify-email', { email, otp: codeTo(email) })).status).toBe(200);
        expect(await browser.isSignedIn()).toBe(true);
        keys.add(browser.jar.get(PAGE_KEY_COOKIE));

        const session = (await (await browser.get('/api/auth/get-session')).json()) as { user: { id: string } };
        const change = await browser.post(`change-password?reader=${session.user.id}`, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD, revokeOtherSessions: true });

        expect(change.status).toBe(200);
        expect(await browser.isSignedIn()).toBe(true);
        keys.add(browser.jar.get(PAGE_KEY_COOKIE));

        // One for each session.
        expect(keys.size).toBe(4);
    });

    test('the daily renewal renews both', async () => {
        const { browser } = await signedUp();

        later(2 * DAY_MS);

        const renewed = (await browser.get('/api/categories')).headers.getSetCookie();

        expect(renewed.map((cookie) => cookie.split('=')[0]).sort()).toEqual([SESSION_COOKIE, PAGE_KEY_COOKIE].sort());
        expect(renewed.every((cookie) => cookie.includes(`Max-Age=${(30 * DAY_MS) / 1000}`))).toBe(true);
        expect(await browser.isSignedIn()).toBe(true);
    });
});

describe('the session cookie without its page key', () => {
    test.each([
        ['none', () => undefined],
        ['an empty one', () => ''],
        ['a made-up one', () => 'x'.repeat(43)],
        ['another reader’s', async () => (await signedUp()).browser.jar.get(PAGE_KEY_COOKIE)],
        ['the signature the session cookie carries', (session: string) => decodeURIComponent(session).split('.').at(-1)!],
        ['that signature, written as the key is', (session: string) => Buffer.from(decodeURIComponent(session).split('.').at(-1)!, 'base64').toString('base64url')],
    ])('opens nothing: %s', async (_which, pageKey) => {
        const { browser } = await signedUp();
        const value = await pageKey(browser.jar.get(SESSION_COOKIE)!);

        browser.jar.delete(PAGE_KEY_COOKIE);

        if (value !== undefined)
            browser.jar.set(PAGE_KEY_COOKIE, value);

        for (const path of ['/api/categories', '/api/subscriptions', '/api/items', '/api/preferences', '/api/devices'])
            expect([path, (await browser.get(path)).status]).toEqual([path, 401]);

        expect(await (await browser.get('/api/auth/get-session')).json()).toBeNull();
        expect(await (await browser.get('/api/auth/get-session?disableRefresh=true')).json()).toBeNull();
    });

    test('changes nothing about the account either', async () => {
        const { browser, email, id } = await signedUp();

        browser.jar.delete(PAGE_KEY_COOKIE);

        const tries = [
            ['update-user', { name: 'Mallory' }],
            ['change-password', { currentPassword: PASSWORD, newPassword: NEW_PASSWORD }],
            ['delete-user', { password: PASSWORD }],
            ['email-otp/request-email-change', { newEmail: 'mallory@example.com', password: PASSWORD }],
            ['email-otp/change-email', { newEmail: 'mallory@example.com', otp: '123456' }],
        ] as const;

        for (const [path, body] of tries)
            expect([path, (await browser.post(`${path}?reader=${id}`, body)).status]).toEqual([path, 401]);

        expect(await server.db.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, id))).toEqual([{ name: 'Ada', email }]);
    });

    test('its first use ends the session, so it leaves the reader’s devices', async () => {
        const { browser, id } = await signedUp();

        browser.jar.delete(PAGE_KEY_COOKIE);
        later(2 * MINUTE_MS);

        expect(await browser.isSignedIn()).toBe(false);
        expect(await sessionCount(id)).toBe(0);
    });

    // A browser stores the two cookies one after the other: another request can leave in between.
    test('a session made just now is refused but kept: its page key may still be on its way', async () => {
        const { browser, id } = await signedUp();
        const pageKey = browser.jar.get(PAGE_KEY_COOKIE)!;

        browser.jar.delete(PAGE_KEY_COOKIE);

        expect(await browser.isSignedIn()).toBe(false);
        expect(await sessionCount(id)).toBe(1);

        browser.jar.set(PAGE_KEY_COOKIE, pageKey);
        expect(await browser.isSignedIn()).toBe(true);
    });

    test('it can still sign out, however new it is', async () => {
        const { browser, id } = await signedUp();

        browser.jar.delete(PAGE_KEY_COOKIE);

        expect((await browser.post('sign-out')).status).toBe(200);
        expect(await sessionCount(id)).toBe(0);
        expect([...browser.jar.keys()]).toEqual([]);
    });

    test('signing in again there works, and leaves no second device', async () => {
        const { browser, email, id } = await signedUp();

        browser.jar.delete(PAGE_KEY_COOKIE);
        later(2 * MINUTE_MS);

        expect((await browser.post('sign-in/email', { email, password: PASSWORD })).status).toBe(200);
        expect(await browser.isSignedIn()).toBe(true);
        expect(await sessionCount(id)).toBe(1);
    });

    // Whoever signed up with somebody else's address loses the account when its owner enters the code elsewhere.
    test('it doesn’t count as the browser that signed up when the emailed code is entered', async () => {
        const { browser, email } = await signedUp();

        browser.jar.delete(PAGE_KEY_COOKIE);

        const res = await browser.post('email-otp/verify-email', { email, otp: codeTo(email) });

        expect(res.status).toBe(200);
        expect((await res.json()) as object).toHaveProperty('passwordToken');
    });
});

describe('leaving', () => {
    test('signing out takes both cookies away', async () => {
        const { browser } = await signedUp();

        expect((await browser.post('sign-out')).status).toBe(200);
        expect([...browser.jar.keys()]).toEqual([]);
    });

    test('so does deleting the account, but not a try with the wrong password', async () => {
        const { browser, id } = await signedUp();

        expect((await browser.post(`delete-user?reader=${id}`, { password: 'not my password' })).status).toBe(400);
        expect(await browser.isSignedIn()).toBe(true);

        expect((await browser.post(`delete-user?reader=${id}`, { password: PASSWORD })).status).toBe(200);
        expect([...browser.jar.keys()]).toEqual([]);
    });

    test('a page key on its own is nobody', async () => {
        const { browser } = await signedUp();

        browser.jar.delete(SESSION_COOKIE);

        expect(await browser.isSignedIn()).toBe(false);
    });
});
