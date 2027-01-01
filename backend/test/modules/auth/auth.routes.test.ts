// /api/auth/* over HTTP: Better Auth answers on the full path, before the app-wide JSON parser, and a crash (database
// down) reaches our error handler. What it does (codes, resets, cookies, rate limits) is in auth.service.test.ts.

import { connect } from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, setSystemTime, spyOn, test } from 'bun:test';
import { eq, like, sql } from 'drizzle-orm';
import { MemoryStore } from 'express-rate-limit';
import { createApp } from '../../../src/app';
import { logger } from '../../../src/config/logger';
import type { Email } from '../../../src/lib/email';
import { sessions, users, verifications } from '../../../src/modules/auth/auth.schema';
import { SITE_PATHS } from '../../../src/modules/auth/auth.routes';
import { createAuth } from '../../../src/modules/auth/auth.service';
import { holdNextQuery } from '../../helpers/hold-query';
import { recordOutput, type RecordedOutput } from '../../helpers/output';
import { newVisitor, signIn, signUp, SITE_ORIGIN, startTestApp, type ApiClient, type TestApp } from '../../helpers/test-app';
import { createTestDb } from '../../helpers/test-db';
import { startTestServer } from '../../helpers/test-server';

let server: TestApp;
const sentEmails: Email[] = [];

beforeAll(async () => {
    server = await startTestApp(async (email) => {
        sentEmails.push(email);
    });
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

    // From the library's own list, so a route that an update adds fails this until it is let in on purpose.
    test('every route the site does not use answers like an unknown one', async () => {
        const auth = createAuth(server.db);
        const library = Object.values(auth.api).map((endpoint) => (endpoint as { path?: string }).path?.replace(/:\w+/g, 'x'));
        const unused = [...new Set(library)].filter((path) => path !== undefined && !SITE_PATHS.includes(path));

        expect(unused).toContain('/send-verification-email');
        expect(unused.length).toBeGreaterThan(20);

        for (const path of unused) {
            for (const method of ['GET', 'POST']) {
                const res = await fetch(`${server.url}/api/auth${path}`, { method, headers: { 'Content-Type': 'application/json', Origin: SITE_ORIGIN }, body: method === 'POST' ? '{}' : undefined });

                expect([method, path, res.status, await res.json()]).toEqual([method, path, 404, { error: { code: 'not_found', message: expect.any(String), retryable: false } }]);
            }
        }
    });

    test('the site uses only routes the library has', () => {
        const library = Object.values(createAuth(server.db).api).map((endpoint) => (endpoint as { path?: string }).path);

        expect(SITE_PATHS.filter((path) => !library.includes(path))).toEqual([]);
    });

    test('a body over 100 KB is refused unread, whether it tells its size or not', async () => {
        const body = JSON.stringify({ email: 'ada@example.com', password: 'x'.repeat(200_000) });
        const headers = { 'Content-Type': 'application/json', Origin: SITE_ORIGIN };
        const chunks = new ReadableStream({
            start(controller) {
                controller.enqueue(new TextEncoder().encode(body));
                controller.close();
            },
        });

        for (const res of [
            await fetch(`${server.url}/api/auth/sign-in/email`, { method: 'POST', headers, body }),
            await fetch(`${server.url}/api/auth/sign-in/email`, { method: 'POST', headers, body: chunks }),
            // Without a type the library would read it as well.
            await fetch(`${server.url}/api/auth/sign-out`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', Origin: SITE_ORIGIN }, body }),
        ]) {
            expect(res.status).toBe(413);
            expect(await res.json()).toMatchObject({ error: { code: 'payload_too_large' } });
        }
    });

    test('of what a browser calls itself, 512 characters are stored', async () => {
        const reader = await signUp(server.url);
        const [{ email }] = (await server.db.select({ email: users.email }).from(users).where(eq(users.id, reader.userId))) as [{ email: string }];

        await signIn(server.url, email, `Firefox ${'x'.repeat(12_000)}`);

        const stored = await server.db.select({ userAgent: sessions.userAgent }).from(sessions).where(eq(sessions.userId, reader.userId));

        expect(stored.map(({ userAgent }) => userAgent!.length)).toContain(512);
        expect(Math.max(...stored.map(({ userAgent }) => userAgent!.length))).toBe(512);
    });

    test.each([
        ['for a code', 'email-otp/send-verification-otp', { type: 'email-verification' }],
        ['for a new account', 'sign-up/email', { password: 'correct horse battery staple', name: 'Ada' }],
    ])('an address longer than any real one is refused before it is counted, %s', async (_what, path, fields) => {
        const email = `${'x'.repeat(50_000)}@example.com`;
        const count = spyOn(MemoryStore.prototype, 'increment');

        try {
            const answer = await post(path, { ...fields, email });

            expect([answer.status, answer.body.code]).toEqual([400, 'INVALID_EMAIL']);
            expect(count.mock.calls.filter(([key]) => key.length > 254)).toEqual([]);
        } finally {
            count.mockRestore();
        }
    });

    test('names in any script arrive as they were typed', async () => {
        const email = `${crypto.randomUUID()}@example.com`;
        const res = await fetch(`${server.url}/api/auth/sign-up/email`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Origin: SITE_ORIGIN },
            body: JSON.stringify({ email, password: 'correct horse battery staple', name: 'Zoë 山田 😀' }),
        });

        expect(((await res.json()) as { user: { name: string } }).user.name).toBe('Zoë 山田 😀');
    });
});

const OLD_PASSWORD = 'the first password';
const NEW_PASSWORD = 'a password of my own';

// A request from the site; `cookie` is the browser's, none by default, and `ip` its address, a new one by default.
async function post(path: string, body: object, cookie = '', ip = newVisitor()) {
    const res = await fetch(`${server.url}/api/auth/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: SITE_ORIGIN, Cookie: cookie, 'X-Real-IP': ip },
        body: JSON.stringify(body),
    });

    return {
        status: res.status,
        body: (await res.json()) as { code?: string; passwordToken?: string; isCodeSent?: boolean },
        waitSeconds: Number(res.headers.get('X-Retry-After')),
        cookie: res.headers.getSetCookie().map((setCookie) => setCookie.split(';')[0]).join('; '),
    };
}

const codeTo = (email: string) => sentEmails.filter(({ to }) => to === email).at(-1)?.text.match(/\b\d{6}\b/)?.[0] ?? '';

const emailsTo = (email: string) => sentEmails.filter(({ to }) => to === email).length;

// Whether a browser with this cookie is signed in.
const isSignedIn = async (cookie: string) => (await fetch(`${server.url}/api/categories`, { headers: { Cookie: cookie } })).status === 200;

const signUpAs = (email: string, ip?: string) => post('sign-up/email', { email, password: OLD_PASSWORD, name: 'Ada' }, '', ip);

const canSignIn = async (email: string, password: string) => (await post('sign-in/email', { email, password })).status === 200;

describe('confirming an email', () => {
    test('in the browser that signed up: nothing more to do, and everything keeps working', async () => {
        const email = 'same-browser@example.com';
        const { cookie } = await signUpAs(email);
        const confirmed = await post('email-otp/verify-email', { email, otp: codeTo(email) }, cookie);

        expect(confirmed.status).toBe(200);
        expect(confirmed.body.passwordToken).toBeUndefined();
        expect(await isSignedIn(confirmed.cookie)).toBe(true);
        expect(await canSignIn(email, OLD_PASSWORD)).toBe(true);
    });

    test('a new email from an account without a password says so, and where to get one', async () => {
        const email = 'no-password-yet@example.com';

        await signUpAs(email);

        const { cookie } = await post('email-otp/verify-email', { email, otp: codeTo(email) });
        const { user } = (await (await fetch(`${server.url}/api/auth/get-session`, { headers: { Cookie: cookie } })).json()) as { user: { id: string } };
        const answer = await post(`email-otp/request-email-change?reader=${user.id}`, { newEmail: 'moved@example.com', password: OLD_PASSWORD }, cookie);

        expect([answer.status, answer.body.code]).toEqual([400, 'CREDENTIAL_ACCOUNT_NOT_FOUND']);
    });

    test('in another browser: whoever signed up is out, and the owner chooses the password', async () => {
        const email = 'other-browser@example.com';
        const stranger = await signUpAs(email);
        const owner = await post('email-otp/verify-email', { email, otp: codeTo(email) });

        expect(owner.status).toBe(200);
        expect(await isSignedIn(stranger.cookie)).toBe(false);
        expect(await canSignIn(email, OLD_PASSWORD)).toBe(false);
        // Closing the page here loses nothing: they are in, and a reset link sets a password too.
        expect(await isSignedIn(owner.cookie)).toBe(true);

        expect((await post('reset-password', { newPassword: NEW_PASSWORD, token: owner.body.passwordToken })).status).toBe(200);
        expect(await canSignIn(email, NEW_PASSWORD)).toBe(true);
        expect(await canSignIn(email, OLD_PASSWORD)).toBe(false);
        expect((await post('reset-password', { newPassword: OLD_PASSWORD, token: owner.body.passwordToken })).body.code).toBe('INVALID_TOKEN');
    });

    test('signed in to another account there, it is still another browser', async () => {
        const email = 'shared-computer@example.com';
        const stranger = await signUpAs(email);
        const somebodyElse = await signUpAs('somebody-else@example.com');
        const owner = await post('email-otp/verify-email', { email, otp: codeTo(email) }, somebodyElse.cookie);

        expect(owner.body.passwordToken).toBeString();
        expect(await isSignedIn(stranger.cookie)).toBe(false);
        expect(await canSignIn('somebody-else@example.com', OLD_PASSWORD)).toBe(true);
    });

    // Whoever signed up moves the account to an inbox of their own, between the code being found right and their way in being ended.
    test('an account that is moved away meanwhile lets nobody in', async () => {
        const email = 'moved-away@example.com';
        const inbox = 'moved-to@example.com';
        const stranger = await signUpAs(email);
        const code = codeTo(email);
        const { user } = (await (await fetch(`${server.url}/api/auth/get-session`, { headers: { Cookie: stranger.cookie } })).json()) as { user: { id: string } };

        await post(`email-otp/request-email-change?reader=${user.id}`, { newEmail: inbox, password: OLD_PASSWORD }, stranger.cookie);

        // Before the route, in the route, and as the address is about to be confirmed.
        let looks = 0;
        const held = await holdNextQuery(server.db, (text, values) => text.includes('from "users"') && values.includes(email) && ++looks === 3, () =>
            post('email-otp/verify-email', { email, otp: code }));

        expect((await post(`email-otp/change-email?reader=${user.id}`, { newEmail: inbox, otp: codeTo(inbox) }, stranger.cookie)).status).toBe(200);

        const owner = await held.release();

        expect([owner.status, owner.body.code, owner.cookie]).toEqual([400, 'INVALID_OTP', '']);
        expect(await server.db.select({ email: users.email }).from(users).where(eq(users.id, user.id))).toEqual([{ email: inbox }]);
    });

    test('a wrong code there changes nothing', async () => {
        const email = 'wrong-code@example.com';
        const { cookie } = await signUpAs(email);
        const wrong = codeTo(email) === '000000' ? '111111' : '000000';

        expect((await post('email-otp/verify-email', { email, otp: wrong })).body.code).toBe('INVALID_OTP');
        expect(await isSignedIn(cookie)).toBe(true);
        expect(await canSignIn(email, OLD_PASSWORD)).toBe(true);
    });
});

// Each takes a moment to check the old password, and the new one is saved meanwhile.
describe('a sign-in with the old password, while it is being changed', () => {
    const isSessionInsert = (text: string) => text.startsWith('insert into "sessions"');
    const isPasswordUpdate = (text: string) => text.startsWith('update "accounts"');

    async function reader(name: string) {
        const email = `${name}@example.com`;
        const { cookie } = await signUpAs(email);
        const { user } = (await (await fetch(`${server.url}/api/auth/get-session`, { headers: { Cookie: cookie } })).json()) as { user: { id: string } };

        return { email, cookie, id: user.id };
    }

    const ways = [
        ['with a reset link', async ({ email }: { email: string }) => {
            await post('request-password-reset', { email });

            const token = sentEmails.filter(({ to }) => to === email).at(-1)!.text.match(/token=([\w-]+)/)![1];

            return () => post('reset-password', { newPassword: NEW_PASSWORD, token });
        }],
        ['in Settings, signing the others out', async ({ id, cookie }: { id: string; cookie: string }) =>
            () => post(`change-password?reader=${id}`, { currentPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD, revokeOtherSessions: true }, cookie)],
    ] as const;

    test.each(ways)('%s: refused when it ends after the change', async (_way, prepare) => {
        const account = await reader(`late-${crypto.randomUUID()}`);
        const change = await prepare(account);
        const held = await holdNextQuery(server.db, isSessionInsert, () => post('sign-in/email', { email: account.email, password: OLD_PASSWORD }));

        expect((await change()).status).toBe(200);

        const late = await held.release();

        expect([late.status, late.body.code]).toEqual([401, 'INVALID_EMAIL_OR_PASSWORD']);
        expect(await isSignedIn(late.cookie)).toBe(false);
        expect(await canSignIn(account.email, NEW_PASSWORD)).toBe(true);
    });

    // Everybody is signed out just before the new password is saved: this one came in between.
    test.each(ways)('%s: signed out again when it ends just before', async (_way, prepare) => {
        const account = await reader(`between-${crypto.randomUUID()}`);
        const held = await holdNextQuery(server.db, isPasswordUpdate, await prepare(account));
        const between = await post('sign-in/email', { email: account.email, password: OLD_PASSWORD });

        expect(between.status).toBe(200);

        const changed = await held.release();

        expect(changed.status).toBe(200);
        expect(await isSignedIn(between.cookie)).toBe(false);

        // The browser that changed it in Settings stays signed in.
        if (changed.cookie)
            expect(await isSignedIn(changed.cookie)).toBe(true);
    });

    test('a change in Settings that was under way does not overwrite the password from a reset link', async () => {
        const account = await reader('overwritten');
        const other = await post('sign-in/email', { email: account.email, password: OLD_PASSWORD });
        const reset = await ways[0][1](account);
        const held = await holdNextQuery(server.db, isPasswordUpdate, () =>
            post(`change-password?reader=${account.id}`, { currentPassword: OLD_PASSWORD, newPassword: 'chosen by somebody else', revokeOtherSessions: true }, other.cookie));

        expect((await reset()).status).toBe(200);

        const late = await held.release();

        expect(late.status).toBe(400);
        expect(await isSignedIn(late.cookie)).toBe(false);
        expect(await canSignIn(account.email, NEW_PASSWORD)).toBe(true);
        expect(await canSignIn(account.email, 'chosen by somebody else')).toBe(false);
    });

    // Its password is saved before its new session is: the reset came in between.
    test('a change in Settings that a reset link overtook starts no session', async () => {
        const account = await reader('overtaken');
        const other = await post('sign-in/email', { email: account.email, password: OLD_PASSWORD });
        const reset = await ways[0][1](account);
        const held = await holdNextQuery(server.db, isSessionInsert, () =>
            post(`change-password?reader=${account.id}`, { currentPassword: OLD_PASSWORD, newPassword: 'chosen by somebody else', revokeOtherSessions: true }, other.cookie));

        expect((await reset()).status).toBe(200);

        const late = await held.release();

        expect(late.status).toBe(401);
        expect(await isSignedIn(late.cookie)).toBe(false);
        expect(await server.db.select().from(sessions).where(eq(sessions.userId, account.id))).toEqual([]);
        expect(await canSignIn(account.email, NEW_PASSWORD)).toBe(true);
    });

    test('in Settings, leaving the others signed in: they stay', async () => {
        const { id, email, cookie } = await reader('others-stay');
        const other = await post('sign-in/email', { email, password: OLD_PASSWORD });

        expect((await post(`change-password?reader=${id}`, { currentPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD, revokeOtherSessions: false }, cookie)).status).toBe(200);
        expect([await isSignedIn(cookie), await isSignedIn(other.cookie)]).toEqual([true, true]);
    });

    test('when they can’t be signed out again, the change still answers success', async () => {
        const account = await reader('sweep-fails');
        const change = await ways[0][1](account);
        const logged = spyOn(logger, 'error').mockImplementation(() => {});

        await server.db.execute(sql`create function refuse() returns trigger language plpgsql as $$ begin raise exception 'refused'; end $$`);

        try {
            // Only from the new password on: signing out before it must still work.
            await server.db.execute(sql`create function refuse_later() returns trigger language plpgsql as $$ begin
                create trigger refuse before delete on sessions execute function refuse();
                return new;
            end $$`);
            await server.db.execute(sql`create trigger refuse_later after update on accounts for each row execute function refuse_later()`);

            expect((await change()).status).toBe(200);
            expect(logged).toHaveBeenCalledWith({ error: expect.any(String) }, 'Other sessions not ended');
        } finally {
            await server.db.execute(sql`drop function refuse_later cascade`);
            await server.db.execute(sql`drop function refuse cascade`);
            logged.mockRestore();
        }

        expect(await canSignIn(account.email, NEW_PASSWORD)).toBe(true);
    });
});

describe('asking for a code', () => {
    const askForCode = (email: string, cookie?: string) => post('email-otp/send-verification-otp', { email, type: 'email-verification' }, cookie);

    test('a confirmed address gets none, answered like an unknown one, and no code opens its account', async () => {
        const email = 'confirmed@example.com';
        const { cookie } = await signUpAs(email);

        await post('email-otp/verify-email', { email, otp: codeTo(email) }, cookie);

        const before = emailsTo(email);
        const confirmed = await askForCode(email);
        const unknown = await askForCode('unknown@example.com');

        expect([confirmed.status, confirmed.body]).toEqual([unknown.status, unknown.body]);
        expect(emailsTo(email)).toBe(before);
        expect(emailsTo('unknown@example.com')).toBe(0);
    });

    test('a code sent before the address was confirmed can’t open the account afterwards', async () => {
        const email = 'left-over@example.com';

        await signUpAs(email);
        await server.db.update(users).set({ emailVerified: true }).where(eq(users.email, email));

        expect((await post('email-otp/verify-email', { email, otp: codeTo(email) })).body.code).toBe('INVALID_OTP');
    });

    test('an address gets 5 an hour, the sign-up’s included, then the wait; the password still works', async () => {
        const email = 'impatient@example.com';
        const { cookie } = await signUpAs(email);
        const statuses: number[] = [];

        for (let i = 0; i < 4; i++)
            statuses.push((await askForCode(i % 2 ? email : email.toUpperCase())).status);

        const refused = await askForCode(email);

        expect(statuses).toEqual([200, 200, 200, 200]);
        expect(refused.status).toBe(429);
        expect(refused.waitSeconds).toBeGreaterThan(59 * 60);
        expect(emailsTo(email)).toBe(5);
        expect(await canSignIn(email, OLD_PASSWORD)).toBe(true);
        // The last one sent still confirms, and nobody else has to wait.
        expect((await askForCode('patient@example.com')).status).toBe(200);
        expect((await post('email-otp/verify-email', { email, otp: codeTo(email) }, cookie)).status).toBe(200);
    });

    test('one inbox gets 5 an hour from sign-ups too, whatever follows a + in its address; the accounts are made', async () => {
        const addresses = ['crowd@example.com', ...[1, 2, 3, 4, 5, 6].map((tag) => `crowd+${tag}@example.com`)];
        const answers = [];

        for (const email of addresses)
            answers.push(await signUpAs(email));

        expect(answers.map(({ status }) => status)).toEqual(addresses.map(() => 200));
        expect(addresses.map(emailsTo)).toEqual([1, 1, 1, 1, 1, 0, 0]);
        // The site has to know, or it would say a code is on its way. And a code nobody got must not open the account.
        expect(answers.map(({ body }) => body.isCodeSent)).toEqual([...Array<undefined>(5).fill(undefined), false, false]);
        expect(await isSignedIn(answers.at(-1)!.cookie)).toBe(true);
        expect(await server.db.select().from(verifications).where(like(verifications.identifier, '%crowd+6@example.com'))).toEqual([]);
        expect(await canSignIn('crowd+6@example.com', OLD_PASSWORD)).toBe(true);
        // Asking again says how long to wait.
        expect((await askForCode('crowd+6@example.com')).status).toBe(429);
    });

    test('codes asked for before there is an account don’t keep the sign-up’s from arriving', async () => {
        const email = 'awaited@example.com';

        for (let i = 0; i < 6; i++)
            await askForCode(email);

        const signedUp = await signUpAs(email);

        expect(emailsTo(email)).toBe(1);
        expect(signedUp.body.isCodeSent).toBeUndefined();
        expect((await post('email-otp/verify-email', { email, otp: codeTo(email) }, signedUp.cookie)).status).toBe(200);
    });

    test('deleting the account and signing up again does not start the count over', async () => {
        const email = 'returning@example.com';

        for (let i = 0; i < 7; i++) {
            await signUpAs(email);
            await server.db.delete(users).where(eq(users.email, email));
        }

        expect(emailsTo(email)).toBe(5);
    });
});

describe('making accounts', () => {
    test('one connection makes 10 an hour, counting only those made; then the wait, and it can still sign in', async () => {
        const ip = newVisitor();
        const address = (index: number) => `account-${index}@example.com`;
        const statuses: number[] = [];

        for (let i = 0; i < 9; i++)
            statuses.push((await signUpAs(address(i), ip)).status);

        // Neither makes an account.
        expect((await signUpAs(address(0), ip)).body.code).toBe('USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL');
        expect((await post('sign-up/email', { email: address(9), password: OLD_PASSWORD, name: '' }, '', ip)).body.code).toBe('INVALID_NAME');

        statuses.push((await signUpAs(address(9), ip)).status);

        const refused = await signUpAs(address(10), ip);

        expect(statuses).toEqual(Array<number>(10).fill(200));
        expect([refused.status, refused.body.code]).toEqual([429, 'TOO_MANY_SIGN_UPS']);
        expect(refused.waitSeconds).toBeGreaterThan(59 * 60);
        // The same for a taken address: otherwise this would tell who has an account, without making one.
        expect((await signUpAs(address(0), ip)).body.code).toBe('TOO_MANY_SIGN_UPS');
        expect(await server.db.select().from(users).where(eq(users.email, address(10)))).toEqual([]);
        expect(emailsTo(address(10))).toBe(0);
        expect((await post('sign-in/email', { email: address(0), password: OLD_PASSWORD }, '', ip)).status).toBe(200);
        expect((await signUpAs(address(10))).status).toBe(200);
    });

    test('a whole IPv6 network is one connection', async () => {
        const address = (index: number) => `network-${index}@example.com`;

        for (let i = 0; i < 10; i++)
            expect((await signUpAs(address(i), `2001:db8:0:${i}::1`)).status).toBe(200);

        expect((await signUpAs(address(10), '2001:db8:0:a::1')).body.code).toBe('TOO_MANY_SIGN_UPS');
        expect((await signUpAs(address(10), '2001:db8:0:100::1')).status).toBe(200);
    });
});

describe('asking for a reset link', () => {
    test('one address gets 5 an hour; past that the answer stays the same and the links sent keep working', async () => {
        const email = 'flooded@example.com';

        await signUpAs(email);

        const before = emailsTo(email);
        const answers = [];

        for (let i = 0; i < 7; i++)
            answers.push(await post('request-password-reset', { email, redirectTo: `${SITE_ORIGIN}/reset-password` }));

        expect(new Set(answers.map(({ status }) => status))).toEqual(new Set([200]));
        expect(answers.at(-1)?.body).toEqual(answers[0]!.body);
        expect(emailsTo(email) - before).toBe(5);

        // The same inbox, by another address.
        const tagged = 'flooded+tag@example.com';

        await signUpAs(tagged);

        const beforeTagged = emailsTo(tagged);

        await post('request-password-reset', { email: tagged, redirectTo: `${SITE_ORIGIN}/reset-password` });
        expect(emailsTo(tagged)).toBe(beforeTagged);

        const token = new URL(sentEmails.filter(({ to }) => to === email).at(-1)!.text.match(/https?:\/\/\S+/)![0]).searchParams.get('token')!;

        expect((await post('reset-password', { newPassword: NEW_PASSWORD, token })).status).toBe(200);
    });

    test('the link always opens our reset page, whatever address on our site was asked for', async () => {
        const email = 'linked@example.com';

        await signUpAs(email);
        await post('request-password-reset', { email, redirectTo: `${SITE_ORIGIN}/feed/some-page?x=1` });

        const link = new URL(sentEmails.filter(({ to }) => to === email).at(-1)!.text.match(/https?:\/\/\S+/)![0]);

        expect([link.origin, link.pathname, [...link.searchParams.keys()]]).toEqual([SITE_ORIGIN, '/reset-password', ['token']]);
    });
});

describe('a session that renews itself', () => {
    const DAY_MS = 24 * 60 * 60 * 1000;

    afterEach(() => {
        setSystemTime();
    });

    test('a daily reader stays signed in: once a day the browser gets the cookie for 30 more days', async () => {
        const reader = await signUp(server.url);
        const later = Date.now() + 2 * DAY_MS;
        // What the browser's own requests carry, and the site's server's don't.
        const ask = async (headers: Record<string, string>) => {
            setSystemTime(new Date(later));

            return fetch(`${server.url}/api/categories`, { headers: { Cookie: reader.cookie, ...headers } });
        };

        const fromSiteServer = await ask({});
        const fromBrowser = await ask({ Origin: SITE_ORIGIN });
        const renewed = fromBrowser.headers.getSetCookie().find((cookie) => cookie.includes('session_token='));

        expect([fromSiteServer.status, fromBrowser.status]).toEqual([200, 200]);
        // It can't pass a cookie on, so it must not use up the day's renewal.
        expect(fromSiteServer.headers.getSetCookie()).toEqual([]);
        expect(renewed).toContain(`Max-Age=${30 * 24 * 60 * 60}`);
        expect((await ask({ Origin: SITE_ORIGIN })).headers.getSetCookie()).toEqual([]);
    });

    test('an ended session gets no cookie, only the 401', async () => {
        const reader = await signUp(server.url);

        setSystemTime(new Date(Date.now() + 31 * DAY_MS));

        const res = await fetch(`${server.url}/api/categories`, { headers: { Cookie: reader.cookie, Origin: SITE_ORIGIN } });

        expect(res.status).toBe(401);
        expect(res.headers.getSetCookie()).toEqual([]);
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
        ['/api/auth/sign-out', { Host: `${host}/api/auth/${route}?` }],
        ['/api/auth/sign-out', { 'X-Forwarded-Proto': `http://${host}/api/auth/${route}?` }],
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

describe('changing the email', () => {
    const PASSWORD = 'correct horse battery staple';
    const WRONG_PASSWORD = 'not the password';
    const REQUEST_ROUTE = 'email-otp/request-email-change';
    const CHANGE_ROUTE = 'email-otp/change-email';

    const newAddress = () => `${crypto.randomUUID()}@example.com`;

    const emailsTo = (address: string) => sentEmails.filter((email) => email.to === address);

    const codeFor = (address: string) => emailsTo(address).at(-1)?.text.match(/\b\d{6}\b/)?.[0];

    const emailOf = async (reader: ApiClient) => ((await (await reader.get('/api/auth/get-session')).json()) as { user: { email: string } }).user.email;

    const waitingCodes = (reader: ApiClient) => server.db.select().from(verifications).where(like(verifications.identifier, `change-email-otp-${reader.userId}:%`));

    const askForCode = (reader: ApiClient, body: object) => reader.send('POST', `/api/auth/${REQUEST_ROUTE}?reader=${reader.userId}`, body);

    const enterCode = (reader: ApiClient, body: object) => reader.send('POST', `/api/auth/${CHANGE_ROUTE}?reader=${reader.userId}`, body);

    async function answerOf(res: Response) {
        return { status: res.status, code: ((await res.json()) as { code?: string }).code };
    }

    test('one address gets 5 codes an hour, whichever accounts ask', async () => {
        const newEmail = newAddress();
        const statuses: number[] = [];

        for (let i = 0; i < 6; i += 1)
            statuses.push((await askForCode(await signUp(server.url), { newEmail, password: PASSWORD })).status);

        expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
        expect(emailsTo(newEmail)).toHaveLength(5);
    });

    test('without the right password no code is sent', async () => {
        const reader = await signUp(server.url);
        const newEmail = newAddress();

        for (const password of [undefined, '', WRONG_PASSWORD, 'x'.repeat(2000), 12345678]) {
            const answer = await answerOf(await askForCode(reader, { newEmail, password }));

            expect([password, answer]).toEqual([password, { status: 400, code: 'INVALID_PASSWORD' }]);
        }

        expect(emailsTo(newEmail)).toEqual([]);
        expect(await waitingCodes(reader)).toEqual([]);
    });

    test('a taken address is said plainly, and nothing is sent', async () => {
        const reader = await signUp(server.url);

        await signUp(server.url, 'taken@example.com');

        const before = emailsTo('taken@example.com').length;

        for (const newEmail of ['taken@example.com', 'Taken@Example.com'])
            expect(await answerOf(await askForCode(reader, { newEmail, password: PASSWORD }))).toEqual({ status: 400, code: 'EMAIL_IN_USE' });

        expect(emailsTo('taken@example.com')).toHaveLength(before);
        expect(await waitingCodes(reader)).toEqual([]);
    });

    test('the wrong password is said before anything about the address', async () => {
        const reader = await signUp(server.url);
        const taken = await emailOf(await signUp(server.url));

        for (const newEmail of [taken, await emailOf(reader), 'not an address', undefined])
            expect(await answerOf(await askForCode(reader, { newEmail, password: WRONG_PASSWORD }))).toEqual({ status: 400, code: 'INVALID_PASSWORD' });
    });

    test('the reader’s own address is refused, in capitals too, and so is one that isn’t an address', async () => {
        const reader = await signUp(server.url);
        const own = await emailOf(reader);

        for (const newEmail of [own, own.toUpperCase()])
            expect(await answerOf(await askForCode(reader, { newEmail, password: PASSWORD }))).toEqual({ status: 400, code: 'EMAIL_UNCHANGED' });

        expect(await answerOf(await askForCode(reader, { newEmail: 'not an address', password: PASSWORD }))).toEqual({ status: 400, code: 'INVALID_EMAIL' });
        expect((await askForCode(reader, { newEmail: 42, password: PASSWORD })).status).toBe(400);
        expect(await waitingCodes(reader)).toEqual([]);
    });

    test('at most 5 codes an hour, counting only those sent', async () => {
        const reader = await signUp(server.url);
        const other = await signUp(server.url);
        const statuses: number[] = [];

        for (const password of [...Array<string>(3).fill(WRONG_PASSWORD), ...Array<string>(5).fill(PASSWORD)])
            statuses.push((await askForCode(reader, { newEmail: newAddress(), password })).status);

        expect(statuses).toEqual([400, 400, 400, 200, 200, 200, 200, 200]);

        const newEmail = newAddress();
        const refused = await askForCode(reader, { newEmail, password: PASSWORD });

        expect(refused.status).toBe(429);
        expect(Number(refused.headers.get('X-Retry-After'))).toBeGreaterThan(3500);
        expect(emailsTo(newEmail)).toEqual([]);
        expect((await askForCode(other, { newEmail, password: PASSWORD })).status).toBe(200);
    });

    test('shares its 10 tries with the password and the delete', async () => {
        const reader = await signUp(server.url);
        const newEmail = newAddress();
        const tries = [
            ...(await guess(reader, 4)),
            ...(await guess(reader, 3, '/api/auth/delete-user', { password: WRONG_PASSWORD })),
            ...(await guess(reader, 3, `/api/auth/${REQUEST_ROUTE}`, { newEmail, password: WRONG_PASSWORD })),
        ];

        expect(tries.map((res) => res.status)).toEqual(Array<number>(TRIES).fill(400));

        const next = [
            await askForCode(reader, { newEmail, password: PASSWORD }),
            ...(await guess(reader, 1)),
            ...(await guess(reader, 1, '/api/auth/delete-user', { password: PASSWORD })),
        ];

        expect(next.map((res) => res.status)).toEqual([429, 429, 429]);
        expect(emailsTo(newEmail)).toEqual([]);
    });

    test('no other spelling of the first address gets past the limit', async () => {
        const reader = await signUp(server.url);
        const body = { newEmail: newAddress(), password: PASSWORD };

        await guess(reader, TRIES, `/api/auth/${REQUEST_ROUTE}`, { ...body, password: WRONG_PASSWORD });

        for (const path of [...otherSpellings(REQUEST_ROUTE), '/api/auth/email-otp//request-email-change', '/api/auth/email-otp%2Frequest-email-change']) {
            const [res] = await guess(reader, 1, path, body);

            expect([path, [404, 429].includes(res?.status ?? 0)]).toEqual([path, true]);
        }

        await expectRewrittenAddressesRefused(reader, REQUEST_ROUTE, body);
        expect(emailsTo(body.newEmail)).toEqual([]);
    });

    test('no other spelling of the second address gets past the check on whose page it is', async () => {
        const reader = await signUp(server.url);
        const shown = await signUp(server.url);
        const email = await emailOf(reader);
        const newEmail = newAddress();

        await askForCode(reader, { newEmail, password: PASSWORD });

        const body = { newEmail, otp: codeFor(newEmail) };

        for (const path of [...otherSpellings(CHANGE_ROUTE), '/api/auth/email-otp//change-email', '/api/auth/email-otp%2Fchange-email']) {
            const res = await reader.send('POST', `${path}${path.includes('?') ? '&' : '?'}reader=${shown.userId}`, body);

            expect([path, [401, 404].includes(res.status)]).toEqual([path, true]);
        }

        await expectRewrittenAddressesRefused(reader, CHANGE_ROUTE, body);
        expect(await emailOf(reader)).toBe(email);
        // The code was good all along.
        expect((await enterCode(reader, body)).status).toBe(200);
        expect(await emailOf(reader)).toBe(newEmail);
    });

    test('another site can use neither route, and never uses up the reader’s tries', async () => {
        const reader = await signUp(server.url);
        const email = await emailOf(reader);
        const newEmail = newAddress();

        await askForCode(reader, { newEmail, password: PASSWORD });

        const forged = (route: string, body: object, headers: Record<string, string>) =>
            fetch(`${server.url}/api/auth/${route}?reader=${reader.userId}`, { method: 'POST', headers: { Origin: 'https://evil.example', ...headers }, body: JSON.stringify(body) });
        const request = { newEmail: newAddress(), password: PASSWORD };
        const change = { newEmail, otp: codeFor(newEmail) };

        // Without the cookie, as a browser sends it from another site.
        for (let i = 0; i <= TRIES; i += 1)
            expect((await forged(REQUEST_ROUTE, request, { 'Content-Type': 'text/plain' })).status).toBe(401);

        expect((await forged(CHANGE_ROUTE, change, { 'Content-Type': 'text/plain' })).status).toBe(401);

        // Even with it, the password and the code.
        for (const [route, body] of [[REQUEST_ROUTE, request], [CHANGE_ROUTE, change]] as const)
            expect((await forged(route, body, { 'Content-Type': 'application/json', Cookie: reader.cookie })).status).toBe(403);

        expect(emailsTo(request.newEmail)).toEqual([]);
        expect(await emailOf(reader)).toBe(email);
        expect((await askForCode(reader, { ...request, password: WRONG_PASSWORD })).status).toBe(400);
    });
});

// Another account signed in since, in another tab: the page still shows the first reader's name and email.
describe('a change from a page left open by another reader', () => {
    const PASSWORDS = { currentPassword: 'correct horse battery staple', newPassword: 'a brand new password', revokeOtherSessions: true };
    const NEW_EMAIL = 'left-open@example.com';

    const nameOf = async (reader: ApiClient) => ((await (await reader.get('/api/auth/get-session')).json()) as { user: { name: string } } | null)?.user.name;

    test.each([
        ['update-user', { name: 'Eve' }],
        ['change-password', PASSWORDS],
        ['delete-user', { password: PASSWORDS.currentPassword }],
        ['email-otp/request-email-change', { newEmail: NEW_EMAIL, password: PASSWORDS.currentPassword }],
        ['email-otp/change-email', { newEmail: NEW_EMAIL, otp: '123456' }],
    ])('%s → 401, and nothing of the reader who is signed in changes', async (route, body) => {
        const reader = await signUp(server.url);
        const shown = await signUp(server.url);

        for (const query of [`?reader=${shown.userId}`, '', `?reader=${shown.userId}&reader=${reader.userId}`]) {
            const res = await reader.send('POST', `/api/auth/${route}${query}`, body);

            expect(res.status).toBe(401);
            expect(res.headers.getSetCookie()).toEqual([]);
        }

        expect(await nameOf(reader)).toBe('Ada');
        expect(sentEmails.filter((email) => email.to === NEW_EMAIL)).toEqual([]);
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
