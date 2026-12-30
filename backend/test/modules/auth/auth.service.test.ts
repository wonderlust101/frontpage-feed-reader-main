// Better Auth against a real (in-memory) Postgres built from our migrations: proves the hand-written schema matches what Better Auth expects.

import { CODE_LIFETIME_MINUTES } from '@frontpage/shared';
import { afterAll, afterEach, beforeAll, describe, expect, mock, setSystemTime, spyOn, test } from 'bun:test';
import { DrizzleQueryError, eq, sql } from 'drizzle-orm';
import { env } from '../../../src/config/env';
import { logger } from '../../../src/config/logger';
import type { Email } from '../../../src/lib/email';
import { sessions, users } from '../../../src/modules/auth/auth.schema';
import { createAuth } from '../../../src/modules/auth/auth.service';
import { recordOutput } from '../../helpers/output';
import { createTestDb } from '../../helpers/test-db';

const PASSWORD = 'correct horse battery';
const NEW_PASSWORD = 'staple battery horse';
const CODE_LIFETIME_MS = CODE_LIFETIME_MINUTES * 60 * 1000;
const API = 'http://localhost:4000';

let testDb: Awaited<ReturnType<typeof createTestDb>>;
let auth: ReturnType<typeof createAuth>;
const sentEmails: Email[] = [];

beforeAll(async () => {
    testDb = await createTestDb();
    auth = createAuth(testDb.db, async (email) => {
        sentEmails.push(email);
    });
});

afterEach(() => {
    setSystemTime();
});

afterAll(async () => {
    await testDb.close();
});

// Signs up a new user and returns the Cookie header for their session.
async function signUp(email: string) {
    const { headers } = await auth.api.signUpEmail({ body: { email, password: PASSWORD, name: 'Ada' }, returnHeaders: true });

    return cookieFrom(headers);
}

// Signs up and verifies the email by code, in the same browser; returns the Cookie header for the signed-in session.
async function signUpVerified(email: string) {
    const cookie = await signUp(email);

    const { headers } = await auth.api.verifyEmailOTP({ body: { email, otp: codeFor(email)! }, headers: new Headers({ cookie }), returnHeaders: true });

    return cookieFrom(headers);
}

// Turns Set-Cookie response headers into a Cookie request header ("name=value; name2=value2").
function cookieFrom(headers: Headers) {
    return headers
        .getSetCookie()
        .map((cookie) => cookie.split(';')[0])
        .join('; ');
}

// The last email sent to `to`, or undefined when none was.
function lastEmailTo(to: string) {
    return sentEmails.filter((email) => email.to === to).at(-1);
}

// The reset token in the last reset email to `to` (its link is the site's ".../reset-password?token=<token>").
function resetTokenFor(to: string) {
    const link = lastEmailTo(to)?.text.match(/https?:\/\/\S+/)?.[0];

    return new URL(link!).searchParams.get('token')!;
}

// The 6-digit code in the last verification email to `to`.
function codeFor(to: string) {
    return lastEmailTo(to)?.text.match(/\b\d{6}\b/)?.[0];
}

// As production would build it (rate limits on, Secure cookies); restores the real env afterwards.
function createInProduction(overrides: Partial<Pick<typeof env, 'AUTH_COOKIE_DOMAIN' | 'AUTH_COOKIE_PREFIX'>> = {}) {
    const saved = {
        NODE_ENV: env.NODE_ENV,
        AUTH_URL: env.AUTH_URL,
        AUTH_SECRET: env.AUTH_SECRET,
        AUTH_COOKIE_DOMAIN: env.AUTH_COOKIE_DOMAIN,
        AUTH_COOKIE_PREFIX: env.AUTH_COOKIE_PREFIX,
        WEB_ORIGINS: env.WEB_ORIGINS,
    };

    Object.assign(env, {
        NODE_ENV: 'production',
        AUTH_SECRET: 'a-long-enough-secret-for-the-guard-0123',
        AUTH_COOKIE_DOMAIN: 'readfrontpage.com',
        ...overrides,
    });

    try {
        return createAuth(testDb.db, async () => {});
    } finally {
        Object.assign(env, saved);
    }
}

// A browser request from the site to an auth endpoint (sign-in by default), with the reader's IP as Railway's edge sets it.
function signInRequest(email: string, ip: string, path = 'sign-in/email', extra: Record<string, string> = {}) {
    return new Request(`${API}/api/auth/${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', 'x-real-ip': ip },
        body: JSON.stringify({ email, password: PASSWORD, ...extra }),
    });
}

// A 6-digit code that is not `code`, for wrong-code tests.
function wrongCode(code: string) {
    return code === '000000' ? '111111' : '000000';
}

describe('production cookies and rate limits', () => {
    test('the session cookie is set for the whole shared domain, so the site sees it too', async () => {
        const prodAuth = createInProduction();
        const res = await prodAuth.handler(signInRequest('nobody-yet@example.com', '203.0.113.1', 'sign-up/email', { name: 'Ada' }));

        expect(res.status).toBe(200);

        const sessionCookie = res.headers.getSetCookie().find((cookie) => cookie.includes('session_token'));

        expect(sessionCookie).toContain('Domain=readfrontpage.com');
    });

    test('staging names its cookie with AUTH_COOKIE_PREFIX, so the production cookie is never read as its own', async () => {
        const stagingAuth = createInProduction({ AUTH_COOKIE_DOMAIN: 'staging.readfrontpage.com', AUTH_COOKIE_PREFIX: 'frontpage-staging' });
        const res = await stagingAuth.handler(signInRequest('staging@example.com', '203.0.113.2', 'sign-up/email', { name: 'Ada' }));
        const sessionCookie = res.headers.getSetCookie().find((cookie) => cookie.includes('session_token'));

        expect(sessionCookie).toStartWith('frontpage-staging.session_token=');
        expect(sessionCookie).toContain('Domain=staging.readfrontpage.com');
    });

    test('each reader (X-Real-IP) gets their own sign-in limit, and the 429 says how long to wait', async () => {
        const prodAuth = createInProduction();
        const responses = [];

        for (let i = 0; i < 4; i += 1)
            responses.push(await prodAuth.handler(signInRequest('nobody@example.com', '203.0.113.10')));

        expect(responses.map((res) => res.status)).toEqual([401, 401, 401, 429]);
        expect(responses[3]?.headers.get('X-Retry-After')).toMatch(/^\d+$/);
        expect((await prodAuth.handler(signInRequest('nobody@example.com', '203.0.113.11'))).status).toBe(401);
    });

    test('session checks are never rate-limited, even from one IP (the site servers)', async () => {
        const prodAuth = createInProduction();
        const SESSION_CHECKS = 150;
        const statuses = new Set<number>();

        for (let i = 0; i < SESSION_CHECKS; i += 1) {
            const res = await prodAuth.handler(new Request(`${API}/api/auth/get-session`, { headers: { 'x-real-ip': '198.51.100.1' } }));

            statuses.add(res.status);
        }

        expect(statuses.has(429)).toBe(false);
    });
});

describe('sign up and sign in', () => {
    test('sign-up creates a user and a session cookie that getSession accepts', async () => {
        const cookie = await signUp('ada@example.com');
        const session = await auth.api.getSession({ headers: new Headers({ cookie }) });

        expect(session?.user.email).toBe('ada@example.com');
        expect(session?.user.name).toBe('Ada');
    });

    test('checking a session is one query (the session joined to its user)', async () => {
        const cookie = await signUp('joan@example.com');

        testDb.queries.length = 0;

        const session = await auth.api.getSession({ headers: new Headers({ cookie }) });

        expect(session?.user.email).toBe('joan@example.com');
        expect(testDb.queries).toHaveLength(1);
    });

    test('the same email cannot sign up twice', async () => {
        await signUp('twice@example.com');
        await expect(signUp('twice@example.com')).rejects.toThrow();
    });

    test('passwords shorter than 8 characters are rejected', async () => {
        await expect(auth.api.signUpEmail({ body: { email: 'short@example.com', password: 'short', name: 'S' } })).rejects.toThrow();
    });

    test('sign-in works with the right password and fails with a wrong one', async () => {
        await signUp('grace@example.com');

        const ok = await auth.api.signInEmail({ body: { email: 'grace@example.com', password: PASSWORD } });

        expect(ok.user.email).toBe('grace@example.com');
        await expect(auth.api.signInEmail({ body: { email: 'grace@example.com', password: 'wrong password' } })).rejects.toThrow();
    });

    test('sign-out ends the session', async () => {
        const cookie = await signUp('leaving@example.com');

        await auth.api.signOut({ headers: new Headers({ cookie }) });
        expect(await auth.api.getSession({ headers: new Headers({ cookie }) })).toBeNull();
    });
});

describe('what a user record accepts', () => {
    const BAD_NAMES = ['', '   ', 'x'.repeat(101), 'a\nb', 'a\u0000b', '\u200b\u200b'];

    // A request from the site, signed in when there is a cookie; answers with the status and Better Auth's error code.
    async function post(path: string, body: Record<string, unknown>, cookie = '', headers: Record<string, string> = { origin: 'http://localhost:3000' }) {
        const res = await auth.handler(
            new Request(`${API}/api/auth/${path}`, {
                method: 'POST',
                headers: { 'content-type': 'application/json', cookie, ...headers },
                body: JSON.stringify(body),
            }),
        );
        const answer = (await res.json()) as { code?: string } | null;

        return { status: res.status, code: answer?.code };
    }

    function signUpAnyone() {
        return signUp(`${crypto.randomUUID()}@example.com`);
    }

    async function readUser(cookie: string) {
        const session = await auth.api.getSession({ headers: new Headers({ cookie }) });

        return session!.user;
    }

    test.each(BAD_NAMES)('sign-up refuses the name %j and makes no account', async (name) => {
        const reader = { email: 'bad-name@example.com', password: PASSWORD };

        expect(await post('sign-up/email', { ...reader, name })).toEqual({ status: 400, code: 'INVALID_NAME' });
        expect((await post('sign-in/email', reader)).status).toBe(401);
    });

    test('a bad name is refused before the email is looked up, so it can’t tell quietly who has an account', async () => {
        await signUp('known@example.com');

        const [known, unknown] = await Promise.all(
            ['known@example.com', 'unknown@example.com'].map((email) => post('sign-up/email', { email, password: PASSWORD, name: '' })),
        );

        expect(known).toEqual({ status: 400, code: 'INVALID_NAME' });
        expect(unknown).toEqual(known);
    });

    test.each([...BAD_NAMES, 42])('an edit refuses the name %j and keeps the old one', async (name) => {
        const cookie = await signUpAnyone();

        expect(await post('update-user', { name }, cookie)).toEqual({ status: 400, code: 'INVALID_NAME' });
        expect((await readUser(cookie)).name).toBe('Ada');
    });

    test.each([
        ['  Ada King  ', 'Ada King'],
        ['Zoë O’Brien 🚀', 'Zoë O’Brien 🚀'],
        ['x'.repeat(100), 'x'.repeat(100)],
    ])('an edit saves %j as %j', async (name, saved) => {
        const cookie = await signUpAnyone();

        expect((await post('update-user', { name }, cookie)).status).toBe(200);
        expect((await readUser(cookie)).name).toBe(saved);
    });

    test('a picture is refused on both routes: nothing shows one, and it would be read on every request', async () => {
        const image = 'https://example.com/ada.png';
        const refused = { status: 400, code: 'IMAGE_NOT_ALLOWED' };
        const cookie = await signUpAnyone();

        expect(await post('sign-up/email', { email: 'picture@example.com', password: PASSWORD, name: 'Ada', image })).toEqual(refused);
        expect(await post('update-user', { image }, cookie)).toEqual(refused);
        expect((await readUser(cookie)).image).toBeNull();
    });

    test.each([
        ['another site', { origin: 'https://evil.example' }, 403],
        ['a request that hides where it comes from', {}, 403],
        ['a plain form, which a browser sends without asking first', { origin: 'http://localhost:3000', 'content-type': 'text/plain' }, 415],
    ])('%s can’t change the name, even with the reader’s cookie', async (_, headers, status) => {
        const cookie = await signUpAnyone();

        expect((await post('update-user', { name: 'Eve' }, cookie, headers)).status).toBe(status);
        expect((await readUser(cookie)).name).toBe('Ada');
    });

    test.each([
        { emailVerified: true },
        { email: 'eve@example.com' },
        { id: 'someone-else' },
        { role: 'admin' },
        { createdAt: '2020-01-01T00:00:00.000Z' },
    ])('%j sent with a name changes nothing but the name', async (extra) => {
        const cookie = await signUpAnyone();
        const before = await readUser(cookie);

        await post('update-user', { name: 'Ada King', ...extra }, cookie);

        const after = await readUser(cookie);

        expect(after).toEqual({ ...before, name: after.name, updatedAt: after.updatedAt });
    });
});

describe('one session per browser', () => {
    // A browser: it keeps the cookies it is given and sends them back.
    function newBrowser() {
        let cookie = '';

        return {
            get cookie() {
                return cookie;
            },
            set cookie(value: string) {
                cookie = value;
            },
            async post(path: string, body: Record<string, unknown>, origin = 'http://localhost:3000') {
                const res = await auth.handler(
                    new Request(`${API}/api/auth/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin, cookie }, body: JSON.stringify(body) }),
                );

                cookie = cookieFrom(res.headers) || cookie;

                return res.status;
            },
            async reader() {
                const session = await auth.api.getSession({ headers: new Headers({ cookie }) });

                return session?.user.email;
            },
        };
    }

    async function sessionCount(email: string) {
        const rows = await testDb.db.select({ id: sessions.id }).from(sessions).innerJoin(users, eq(users.id, sessions.userId)).where(eq(users.email, email));

        return rows.length;
    }

    async function signedUp(email: string) {
        const browser = newBrowser();

        await browser.post('sign-up/email', { email, password: PASSWORD, name: 'Ada' });

        return browser;
    }

    test('confirming the email where you signed up leaves one, and it works', async () => {
        const browser = await signedUp('doubled@example.com');

        expect(await browser.post('email-otp/verify-email', { email: 'doubled@example.com', otp: codeFor('doubled@example.com') })).toBe(200);
        expect(await sessionCount('doubled@example.com')).toBe(1);
        expect(await browser.reader()).toBe('doubled@example.com');
    });

    // The library answers "no session" for a read that failed, which here would look like another browser.
    test('a session read that fails while confirming takes nobody\'s password', async () => {
        const email = 'unlucky@example.com';
        const browser = await signedUp(email);
        const { internalAdapter } = await auth.$context;
        const read = spyOn(internalAdapter, 'findSession').mockRejectedValue(new Error('connection lost'));

        try {
            // Thrown on, for the API's own error handler to log and answer 500.
            await expect(browser.post('email-otp/verify-email', { email, otp: codeFor(email) })).rejects.toThrow('connection lost');
        } finally {
            read.mockRestore();
        }

        expect(await newBrowser().post('sign-in/email', { email, password: PASSWORD })).toBe(200);
        expect(await browser.reader()).toBe(email);
    });

    test('signing in again leaves one; signing in from another browser leaves both', async () => {
        const browser = await signedUp('again@example.com');
        const phone = newBrowser();
        const signIn = { email: 'again@example.com', password: PASSWORD };

        await browser.post('sign-in/email', signIn);
        expect(await sessionCount('again@example.com')).toBe(1);

        await phone.post('sign-in/email', signIn);
        expect(await sessionCount('again@example.com')).toBe(2);
        expect([await browser.reader(), await phone.reader()]).toEqual(['again@example.com', 'again@example.com']);
    });

    test('signing in to another account ends the first one here, and only here', async () => {
        const browser = await signedUp('first@example.com');
        const phone = newBrowser();

        await phone.post('sign-in/email', { email: 'first@example.com', password: PASSWORD });
        await signUp('second@example.com');
        await browser.post('sign-in/email', { email: 'second@example.com', password: PASSWORD });

        expect(await browser.reader()).toBe('second@example.com');
        expect(await phone.reader()).toBe('first@example.com');
        expect(await sessionCount('first@example.com')).toBe(1);
    });

    test('changing the name keeps it', async () => {
        const browser = await signedUp('renamed@example.com');

        await browser.post('update-user', { name: 'Ada King' });

        expect(await sessionCount('renamed@example.com')).toBe(1);
        expect(await browser.reader()).toBe('renamed@example.com');
    });

    test('a sign-in that fails, or that another site forces, ends nothing', async () => {
        const browser = await signedUp('kept@example.com');

        expect(await browser.post('sign-in/email', { email: 'kept@example.com', password: 'not my password' })).toBe(401);
        expect(await browser.post('sign-in/email', { email: 'kept@example.com', password: PASSWORD }, 'https://evil.example')).toBe(403);
        expect(await sessionCount('kept@example.com')).toBe(1);
        expect(await browser.reader()).toBe('kept@example.com');
    });

    test('a made-up old cookie ends nobody’s session and doesn’t get in the way', async () => {
        const victim = await signedUp('victim@example.com');
        const [row] = await testDb.db.select({ token: sessions.token }).from(sessions).innerJoin(users, eq(users.id, sessions.userId)).where(eq(users.email, 'victim@example.com'));
        const browser = newBrowser();

        await signUp('forger@example.com');
        browser.cookie = `better-auth.session_token=${row!.token}.bm90LWEtcmVhbC1zaWduYXR1cmU%3D`;

        expect(await browser.post('sign-in/email', { email: 'forger@example.com', password: PASSWORD })).toBe(200);
        expect(await victim.reader()).toBe('victim@example.com');
    });

    // A dropped connection at just that moment. The sign-in itself has already worked.
    test('an old one that can’t be ended costs nothing but itself: the reader is in, with a working cookie', async () => {
        const browser = await signedUp('stuck@example.com');
        const { internalAdapter } = await auth.$context;
        const deleteSession = internalAdapter.deleteSession;

        internalAdapter.deleteSession = async () => {
            throw new Error('connection terminated');
        };

        try {
            expect(await browser.post('sign-in/email', { email: 'stuck@example.com', password: PASSWORD })).toBe(200);
        } finally {
            internalAdapter.deleteSession = deleteSession;
        }

        expect(await browser.reader()).toBe('stuck@example.com');
        expect(await sessionCount('stuck@example.com')).toBe(2);
    });

    test('confirming twice at once leaves one', async () => {
        const browser = await signedUp('twice-code@example.com');
        const body = { email: 'twice-code@example.com', otp: codeFor('twice-code@example.com') };
        const statuses = await Promise.all([browser.post('email-otp/verify-email', body), browser.post('email-otp/verify-email', body)]);

        expect(statuses.sort()).toEqual([200, 400]);
        expect(await sessionCount('twice-code@example.com')).toBe(1);
    });
});

describe('password reset', () => {
    test('a reset link sets a new password and signs out existing sessions', async () => {
        const cookie = await signUp('forgetful@example.com');

        await auth.api.requestPasswordReset({ body: { email: 'forgetful@example.com', redirectTo: 'http://localhost:3000/reset-password' } });

        expect(lastEmailTo('forgetful@example.com')?.text).toContain('http://localhost:3000/reset-password?token=');

        const token = resetTokenFor('forgetful@example.com');

        await auth.api.resetPassword({ body: { token, newPassword: NEW_PASSWORD } });

        expect(await auth.api.getSession({ headers: new Headers({ cookie }) })).toBeNull();
        await expect(auth.api.signInEmail({ body: { email: 'forgetful@example.com', password: PASSWORD } })).rejects.toThrow();

        const signedIn = await auth.api.signInEmail({ body: { email: 'forgetful@example.com', password: NEW_PASSWORD } });

        expect(signedIn.user.email).toBe('forgetful@example.com');
    });

    test('unknown emails get no link and no error', async () => {
        await auth.api.requestPasswordReset({ body: { email: 'nobody@example.com', redirectTo: 'http://localhost:3000/reset-password' } });
        expect(lastEmailTo('nobody@example.com')).toBeUndefined();
    });

    test('a used reset token cannot be used again', async () => {
        await signUp('once@example.com');
        await auth.api.requestPasswordReset({ body: { email: 'once@example.com', redirectTo: 'http://localhost:3000/reset-password' } });

        const token = resetTokenFor('once@example.com');

        await auth.api.resetPassword({ body: { token, newPassword: NEW_PASSWORD } });
        await expect(auth.api.resetPassword({ body: { token, newPassword: 'another new password' } })).rejects.toThrow();
    });
});

describe('email verification by code', () => {
    test('sign-up emails a 6-digit code', async () => {
        await signUp('coded@example.com');
        expect(lastEmailTo('coded@example.com')?.subject).toBe('Your Frontpage confirmation code');
        expect(codeFor('coded@example.com')).toMatch(/^\d{6}$/);
    });

    test('the right code verifies the email and signs the user in', async () => {
        await signUp('verify@example.com');

        const { response, headers } = await auth.api.verifyEmailOTP({
            body: { email: 'verify@example.com', otp: codeFor('verify@example.com')! },
            returnHeaders: true,
        });

        expect(response.status).toBe(true);
        expect(response.token).toBeTruthy();

        const session = await auth.api.getSession({ headers: new Headers({ cookie: cookieFrom(headers) }) });

        expect(session?.user.email).toBe('verify@example.com');
        expect(session?.user.emailVerified).toBe(true);
    });

    test('a wrong code fails with INVALID_OTP', async () => {
        await signUp('typo@example.com');

        const otp = wrongCode(codeFor('typo@example.com')!);

        await expect(auth.api.verifyEmailOTP({ body: { email: 'typo@example.com', otp } })).rejects.toMatchObject({ body: { code: 'INVALID_OTP' } });
    });

    test('a code older than its lifetime fails with OTP_EXPIRED', async () => {
        await signUp('late@example.com');
        setSystemTime(new Date(Date.now() + CODE_LIFETIME_MS + 1000));
        await expect(auth.api.verifyEmailOTP({ body: { email: 'late@example.com', otp: codeFor('late@example.com')! } })).rejects.toMatchObject({
            body: { code: 'OTP_EXPIRED' },
        });
    });

    test('after 3 wrong codes even the right one fails with TOO_MANY_ATTEMPTS', async () => {
        await signUp('guesser@example.com');

        const otp = codeFor('guesser@example.com')!;

        for (let attempt = 0; attempt < 3; attempt++)
            await expect(auth.api.verifyEmailOTP({ body: { email: 'guesser@example.com', otp: wrongCode(otp) } })).rejects.toThrow();

        await expect(auth.api.verifyEmailOTP({ body: { email: 'guesser@example.com', otp } })).rejects.toMatchObject({ body: { code: 'TOO_MANY_ATTEMPTS' } });
    });

    test('asking for a code for an unknown email sends nothing and reveals nothing', async () => {
        const result = await auth.api.sendVerificationOTP({ body: { email: 'ghost@example.com', type: 'email-verification' } });

        expect(result.success).toBe(true);
        expect(lastEmailTo('ghost@example.com')).toBeUndefined();
    });

    test('codes are stored hashed, never as the code itself', async () => {
        await signUp('hashed@example.com');

        const code = codeFor('hashed@example.com')!;
        const rows = await testDb.db.query.verifications.findMany();

        expect(rows.some((row) => row.value.includes(code))).toBe(false);
    });
});

describe('change password', () => {
    test('a wrong current password fails with INVALID_PASSWORD', async () => {
        const cookie = await signUp('changer@example.com');

        await expect(
            auth.api.changePassword({ body: { currentPassword: 'not my password', newPassword: NEW_PASSWORD }, headers: new Headers({ cookie }) }),
        ).rejects.toMatchObject({ body: { code: 'INVALID_PASSWORD' } });
    });

    test('revokeOtherSessions signs out other devices but keeps this one', async () => {
        const otherDevice = await signUp('two-devices@example.com');
        const { headers: signInHeaders } = await auth.api.signInEmail({
            body: { email: 'two-devices@example.com', password: PASSWORD },
            returnHeaders: true,
        });
        const thisDevice = cookieFrom(signInHeaders);

        const { headers } = await auth.api.changePassword({
            body: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD, revokeOtherSessions: true },
            headers: new Headers({ cookie: thisDevice }),
            returnHeaders: true,
        });

        // Better Auth swaps this device's session for a new one when it revokes the others.
        const thisDeviceNow = cookieFrom(headers) || thisDevice;

        expect(await auth.api.getSession({ headers: new Headers({ cookie: otherDevice }) })).toBeNull();
        expect((await auth.api.getSession({ headers: new Headers({ cookie: thisDeviceNow }) }))?.user.email).toBe('two-devices@example.com');
    });
});

describe('password changed notice', () => {
    const NOTICE = 'Your Frontpage password was changed';

    function noticesTo(to: string) {
        return sentEmails.filter((email) => email.to === to && email.subject === NOTICE).length;
    }

    test('a reset by link sends one notice', async () => {
        await signUpVerified('reset-notice@example.com');
        await auth.api.requestPasswordReset({ body: { email: 'reset-notice@example.com', redirectTo: 'http://localhost:3000/reset-password' } });
        await auth.api.resetPassword({ body: { token: resetTokenFor('reset-notice@example.com'), newPassword: NEW_PASSWORD } });

        expect(noticesTo('reset-notice@example.com')).toBe(1);
    });

    test('a change-password result without a user sends nothing and does not throw', async () => {
        // Guards against Better Auth changing what /change-password returns: the password has already changed by then.
        const after = auth.options.hooks.after as unknown as (ctx: unknown) => Promise<unknown>;
        const before = sentEmails.length;

        await after({ path: '/change-password', context: { returned: { token: null } } });

        expect(sentEmails.length).toBe(before);
    });

    test('changing the password in the app sends one notice', async () => {
        const cookie = await signUpVerified('change-notice@example.com');

        await auth.api.changePassword({ body: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD }, headers: new Headers({ cookie }) });

        expect(noticesTo('change-notice@example.com')).toBe(1);
    });

    test('a change over HTTP, the way the site sends it, sends one notice', async () => {
        const cookie = await signUpVerified('http-notice@example.com');
        const res = await auth.handler(
            new Request(`${API}/api/auth/change-password`, {
                method: 'POST',
                headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', cookie },
                body: JSON.stringify({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD }),
            }),
        );

        expect(res.status).toBe(200);
        expect(noticesTo('http-notice@example.com')).toBe(1);
    });

    test('a wrong current password sends no notice', async () => {
        const cookie = await signUpVerified('wrong-notice@example.com');

        await expect(
            auth.api.changePassword({ body: { currentPassword: 'not my password', newPassword: NEW_PASSWORD }, headers: new Headers({ cookie }) }),
        ).rejects.toMatchObject({ body: { code: 'INVALID_PASSWORD' } });
        expect(noticesTo('wrong-notice@example.com')).toBe(0);
    });

    test('an unverified reader gets no notice: the address may not be theirs', async () => {
        const cookie = await signUp('unverified-notice@example.com');

        await auth.api.changePassword({ body: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD }, headers: new Headers({ cookie }) });

        expect(noticesTo('unverified-notice@example.com')).toBe(0);
    });

    // Every other test hands in a sender of its own; this is the real one, with a mail service that refuses.
    test("an email the mail service refuses never fails the reader's request, and is logged without the address", async () => {
        const logged = spyOn(logger, 'error');
        const send = spyOn(globalThis, 'fetch').mockImplementation((async () => new Response('no', { status: 500 })) as unknown as typeof fetch);

        Object.assign(env, { RESEND_API_KEY: 'a-made-up-key', EMAIL_FROM: 'Frontpage <hello@example.com>' });

        try {
            const signedUp = await createAuth(testDb.db).api.signUpEmail({ body: { email: 'refused-mail@example.com', password: PASSWORD, name: 'Ada' } });

            expect(signedUp.user.email).toBe('refused-mail@example.com');

            const messages = () => logged.mock.calls.map(([, message]) => message);

            // Nobody waits for the email, the request least of all.
            for (let tries = 0; tries < 200 && !messages().includes('Email failed'); tries++)
                await Bun.sleep(5);

            expect(messages()).toContain('Email failed');
            expect(send.mock.calls[0]?.[0]).toBe('https://api.resend.com/emails');
            expect(JSON.stringify(logged.mock.calls)).not.toContain('refused-mail@example.com');
        } finally {
            Object.assign(env, { RESEND_API_KEY: undefined, EMAIL_FROM: undefined });
            send.mockRestore();
            logged.mockRestore();
        }
    });

    test("an email that fails never fails the reader's request", async () => {
        const logged = spyOn(logger, 'error');
        // Records each email (so the sign-up code can be read), then fails the way a broken email would.
        const failingAuth = createAuth(testDb.db, (email) => {
            sentEmails.push(email);
            throw new Error('mail is down');
        });

        try {
            const signedUp = await failingAuth.api.signUpEmail({ body: { email: 'failing-mail@example.com', password: PASSWORD, name: 'Ada' }, returnHeaders: true });

            const { headers } = await failingAuth.api.verifyEmailOTP({
                body: { email: 'failing-mail@example.com', otp: codeFor('failing-mail@example.com')! },
                headers: new Headers({ cookie: cookieFrom(signedUp.headers) }),
                returnHeaders: true,
            });
            const changed = await failingAuth.api.changePassword({
                body: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
                headers: new Headers({ cookie: cookieFrom(headers) }),
            });

            expect(changed.user.email).toBe('failing-mail@example.com');
            expect(logged).toHaveBeenCalledWith({ error: expect.stringContaining('Error: mail is down') }, 'Email failed to build');
        } finally {
            logged.mockRestore();
        }
    });
});

describe('account deleted email', () => {
    const NOTICE = 'Your Frontpage account was deleted';

    function deleteRequest(cookie: string, password = PASSWORD) {
        return new Request(`${API}/api/auth/delete-user`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', cookie },
            body: JSON.stringify({ password }),
        });
    }

    function noticesTo(to: string) {
        return sentEmails.filter((email) => email.to === to && email.subject === NOTICE).length;
    }

    test('a verified reader gets exactly one', async () => {
        const cookie = await signUpVerified('deleted@example.com');

        expect((await auth.handler(deleteRequest(cookie))).status).toBe(200);
        expect(noticesTo('deleted@example.com')).toBe(1);
    });

    test('an unverified reader gets none: the address may not be theirs', async () => {
        const cookie = await signUp('deleted-unverified@example.com');

        expect((await auth.handler(deleteRequest(cookie))).status).toBe(200);
        expect(noticesTo('deleted-unverified@example.com')).toBe(0);
    });

    test('a wrong password sends none', async () => {
        const cookie = await signUpVerified('wrong-delete@example.com');
        const res = await auth.handler(deleteRequest(cookie, 'not my password'));

        expect(res.status).toBe(400);
        expect(await res.json()).toMatchObject({ code: 'INVALID_PASSWORD' });
        expect(noticesTo('wrong-delete@example.com')).toBe(0);
    });

    test('an email that fails to send still answers success', async () => {
        const logged = spyOn(logger, 'error');
        const failingAuth = createAuth(testDb.db, () => {
            throw new Error('mail is down');
        });

        try {
            const cookie = await signUpVerified('deleted-mail-down@example.com');

            expect((await failingAuth.handler(deleteRequest(cookie))).status).toBe(200);
            expect(logged).toHaveBeenCalledWith({ error: expect.stringContaining('Error: mail is down') }, 'Email failed to build');
        } finally {
            logged.mockRestore();
        }
    });

    test('two deletes at once send one', async () => {
        const cookie = await signUpVerified('deleted-twice@example.com');
        const responses = await Promise.all([auth.handler(deleteRequest(cookie)), auth.handler(deleteRequest(cookie))]);

        expect(responses.map((res) => res.status)).toEqual([200, 200]);
        expect(noticesTo('deleted-twice@example.com')).toBe(1);
    });
});

describe('changing the email', () => {
    const NOTICE = 'Your Frontpage email was changed';

    // A request from the site to one of the two routes; answers with the status and Better Auth's error code.
    async function post(route: 'request-email-change' | 'change-email', cookie: string, body: Record<string, unknown>, on = auth, ip = '203.0.113.20') {
        const res = await on.handler(
            new Request(`${API}/api/auth/email-otp/${route}`, {
                method: 'POST',
                headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', 'x-real-ip': ip, cookie },
                body: JSON.stringify(body),
            }),
        );

        return { status: res.status, code: ((await res.json()) as { code?: string }).code };
    }

    // Asks for a code with the right password, and reads it from the email.
    async function askForCode(cookie: string, newEmail: string, on = auth) {
        expect(await post('request-email-change', cookie, { newEmail, password: PASSWORD }, on)).toEqual({ status: 200, code: undefined });

        return codeFor(newEmail.toLowerCase())!;
    }

    async function readUser(cookie: string) {
        const session = await auth.api.getSession({ headers: new Headers({ cookie }) });

        return session!.user;
    }

    function askForResetLink(email: string) {
        return auth.api.requestPasswordReset({ body: { email, redirectTo: 'http://localhost:3000/reset-password' } });
    }

    function changePassword(cookie: string, revokeOtherSessions = false) {
        return auth.api.changePassword({
            body: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD, revokeOtherSessions },
            headers: new Headers({ cookie }),
        });
    }

    // Runs `run` with the database refusing to delete reset links, or codes for a new address.
    async function whileCannotGo<T>(kind: 'reset-password:' | 'change-email-otp-', run: () => Promise<T>) {
        await testDb.db.execute(sql`create function refuse() returns trigger language plpgsql as $$ begin raise exception 'refused'; end $$`);
        await testDb.db.execute(sql.raw(`create trigger refuse before delete on verifications for each row when (old.identifier like '${kind}%') execute function refuse()`));

        try {
            return await run();
        } finally {
            await testDb.db.execute(sql`drop function refuse cascade`);
        }
    }

    // Runs `run` with a reset link stored, token "during-<reader id>", just as an email is written: where one asked for
    // between the cancel and the switch lands.
    async function withLinkStoredDuringSwitch<T>(run: () => Promise<T>) {
        await testDb.db.execute(sql`
            create function store_link() returns trigger language plpgsql as $$ begin
                insert into verifications (id, identifier, value, expires_at)
                values ('during-' || old.id, 'reset-password:during-' || old.id, old.id, '2100-01-01');
                return new;
            end $$
        `);
        await testDb.db.execute(sql`create trigger store_link before update on users for each row when (new.email <> old.email) execute function store_link()`);

        try {
            return await run();
        } finally {
            await testDb.db.execute(sql`drop function store_link cascade`);
        }
    }

    function noticesTo(to: string) {
        return sentEmails.filter((email) => email.to === to && email.subject === NOTICE).length;
    }

    test('the right code moves the account, and every device stays signed in', async () => {
        const cookie = await signUp('old@example.com');
        const { headers } = await auth.api.signInEmail({ body: { email: 'old@example.com', password: PASSWORD }, returnHeaders: true });
        const otp = await askForCode(cookie, 'New@Example.com');

        expect(lastEmailTo('new@example.com')?.text).toContain('confirm your new email address');
        expect(await post('change-email', cookie, { newEmail: 'New@Example.com', otp })).toEqual({ status: 200, code: undefined });

        for (const device of [cookie, cookieFrom(headers)])
            expect(await readUser(device)).toMatchObject({ email: 'new@example.com', emailVerified: true });

        await expect(auth.api.signInEmail({ body: { email: 'old@example.com', password: PASSWORD } })).rejects.toThrow();
        expect((await auth.api.signInEmail({ body: { email: 'new@example.com', password: PASSWORD } })).user.email).toBe('new@example.com');
    });

    test('a reset link sent before no longer works, and another reader’s still does', async () => {
        const cookie = await signUp('linked@example.com');

        await signUp('linked-other@example.com');
        await askForResetLink('linked@example.com');
        await askForResetLink('linked-other@example.com');

        const otp = await askForCode(cookie, 'linked-new@example.com');

        expect((await post('change-email', cookie, { newEmail: 'linked-new@example.com', otp })).status).toBe(200);
        await expect(auth.api.resetPassword({ body: { token: resetTokenFor('linked@example.com'), newPassword: NEW_PASSWORD } })).rejects.toMatchObject({ body: { code: 'INVALID_TOKEN' } });
        expect((await auth.api.resetPassword({ body: { token: resetTokenFor('linked-other@example.com'), newPassword: NEW_PASSWORD } })).status).toBe(true);
    });

    test('if cancelling the links fails, the email doesn’t change', async () => {
        const cookie = await signUp('links-stuck@example.com');
        const before = await readUser(cookie);

        await askForResetLink('links-stuck@example.com');

        const otp = await askForCode(cookie, 'links-stuck-new@example.com');

        await expect(whileCannotGo('reset-password:', () => post('change-email', cookie, { newEmail: 'links-stuck-new@example.com', otp }))).rejects.toBeInstanceOf(DrizzleQueryError);

        expect(await readUser(cookie)).toEqual(before);
    });

    test.each([
        ['a verified', signUpVerified],
        ['an unverified', signUp],
    ])('a reset link stored during the switch no longer works, for %s reader', async (_, signUpReader) => {
        const id = crypto.randomUUID();
        const cookie = await signUpReader(`${id}@example.com`);
        const newEmail = `${id}-new@example.com`;
        const token = `during-${(await readUser(cookie)).id}`;
        const otp = await askForCode(cookie, newEmail);

        expect((await withLinkStoredDuringSwitch(() => post('change-email', cookie, { newEmail, otp }))).status).toBe(200);
        await expect(auth.api.resetPassword({ body: { token, newPassword: NEW_PASSWORD } })).rejects.toMatchObject({ body: { code: 'INVALID_TOKEN' } });
    });

    test('when that link can’t be cancelled, the change still answers success and the old address still hears', async () => {
        const cookie = await signUpVerified('link-stays@example.com');
        const newEmail = 'link-stays-new@example.com';
        const otp = await askForCode(cookie, newEmail);
        const logged = spyOn(logger, 'error');

        try {
            const answer = await whileCannotGo('reset-password:', () => withLinkStoredDuringSwitch(() => post('change-email', cookie, { newEmail, otp })));

            expect(answer).toEqual({ status: 200, code: undefined });
            expect(noticesTo('link-stays@example.com')).toBe(1);
            expect(logged).toHaveBeenCalledWith({ error: expect.stringContaining('PostgresError') }, 'Reset links not cancelled');
            expect(JSON.stringify(logged.mock.calls)).not.toContain('link-stays');
        } finally {
            logged.mockRestore();
        }
    });

    test('saving a name and confirming the email leave a reset link working', async () => {
        const cookie = await signUp('link-kept@example.com');
        const otp = codeFor('link-kept@example.com')!;

        await askForResetLink('link-kept@example.com');
        await auth.api.updateUser({ body: { name: 'Ada L.' }, headers: new Headers({ cookie }) });
        await auth.api.verifyEmailOTP({ body: { email: 'link-kept@example.com', otp }, headers: new Headers({ cookie }) });

        expect((await auth.api.resetPassword({ body: { token: resetTokenFor('link-kept@example.com'), newPassword: NEW_PASSWORD } })).status).toBe(true);
    });

    test('a password change cancels a waiting code, though the other devices stay signed in, and another reader’s still works', async () => {
        const cookie = await signUp('waiting@example.com');
        const other = await signUp('waiting-other@example.com');
        const otp = await askForCode(cookie, 'waiting-new@example.com');
        const otherOtp = await askForCode(other, 'waiting-other-new@example.com');

        await changePassword(cookie);

        expect(await post('change-email', cookie, { newEmail: 'waiting-new@example.com', otp })).toEqual({ status: 400, code: 'INVALID_OTP' });
        expect((await readUser(cookie)).email).toBe('waiting@example.com');
        expect((await post('change-email', other, { newEmail: 'waiting-other-new@example.com', otp: otherOtp })).status).toBe(200);
    });

    test('when that code can’t be cancelled, the password change still answers success and the reader still hears', async () => {
        const cookie = await signUpVerified('code-stays@example.com');
        const logged = spyOn(logger, 'error');

        await askForCode(cookie, 'code-stays-new@example.com');

        try {
            const answer = await whileCannotGo('change-email-otp-', () => changePassword(cookie));

            expect(answer.user.email).toBe('code-stays@example.com');
            expect(lastEmailTo('code-stays@example.com')?.subject).toBe('Your Frontpage password was changed');
            expect(logged).toHaveBeenCalledWith({ error: expect.stringContaining('PostgresError') }, 'Email codes not cancelled');
            expect(JSON.stringify(logged.mock.calls)).not.toContain('code-stays');
        } finally {
            logged.mockRestore();
        }
    });

    test('the steps in the heads-up, in their order, lock out a thief who moved the account to their own inbox', async () => {
        const owner = await signUpVerified('robbed@example.com');
        const { headers } = await auth.api.signInEmail({ body: { email: 'robbed@example.com', password: PASSWORD }, returnHeaders: true });
        const thief = cookieFrom(headers);
        const inbox = 'thief@example.com';

        expect((await post('change-email', thief, { newEmail: inbox, otp: await askForCode(thief, inbox) })).status).toBe(200);

        await askForResetLink(inbox);

        const token = resetTokenFor(inbox);

        // The account is confirmed, so no code goes to it: one would sign them in again.
        await auth.api.sendVerificationOTP({ body: { email: inbox, type: 'email-verification' } });
        expect(codeFor(inbox)).toBeUndefined();

        // The email goes back: from here on, nothing in the thief's inbox works.
        expect((await post('change-email', owner, { newEmail: 'robbed@example.com', otp: await askForCode(owner, 'robbed@example.com') })).status).toBe(200);
        await expect(auth.api.resetPassword({ body: { token, newPassword: NEW_PASSWORD } })).rejects.toMatchObject({ body: { code: 'INVALID_TOKEN' } });

        // Then the password, with "Sign out other devices" ticked.
        await changePassword(owner, true);

        expect(await auth.api.getSession({ headers: new Headers({ cookie: thief }) })).toBeNull();
    });

    test('the old address hears about it, once, only if it was verified', async () => {
        const verified = await signUpVerified('heads-up@example.com');
        const unverified = await signUp('no-heads-up@example.com');

        for (const [cookie, newEmail] of [[verified, 'heads-up-new@example.com'], [unverified, 'no-heads-up-new@example.com']] as const) {
            const otp = await askForCode(cookie, newEmail);

            expect((await post('change-email', cookie, { newEmail, otp: wrongCode(otp) })).status).toBe(400);

            const answers = await Promise.all([1, 2].map(() => post('change-email', cookie, { newEmail, otp })));

            expect(answers.map((answer) => answer.status).sort()).toEqual([200, 400]);
        }

        expect(noticesTo('heads-up@example.com')).toBe(1);
        expect(noticesTo('no-heads-up@example.com')).toBe(0);
        // Nor does the new address hear of it.
        expect([noticesTo('heads-up-new@example.com'), noticesTo('no-heads-up-new@example.com')]).toEqual([0, 0]);
    });

    test('an email that fails to send still answers success', async () => {
        const logged = spyOn(logger, 'error');
        // Records each email (so the code can be read), then fails the way a broken email would.
        const failingAuth = createAuth(testDb.db, (email) => {
            sentEmails.push(email);
            throw new Error('mail is down');
        });

        try {
            const cookie = await signUpVerified('moved-mail-down@example.com');
            const otp = await askForCode(cookie, 'moved-mail-down-new@example.com', failingAuth);

            expect((await post('change-email', cookie, { newEmail: 'moved-mail-down-new@example.com', otp }, failingAuth)).status).toBe(200);
            expect(noticesTo('moved-mail-down@example.com')).toBe(1);
            expect(logged).toHaveBeenCalledWith({ error: expect.stringContaining('Error: mail is down') }, 'Email failed to build');
        } finally {
            logged.mockRestore();
        }
    });

    test('only the newest code works', async () => {
        const cookie = await signUp('two-codes@example.com');
        const newEmail = 'two-codes-new@example.com';
        const first = await askForCode(cookie, newEmail);
        const second = await askForCode(cookie, newEmail);

        expect(await post('change-email', cookie, { newEmail, otp: first })).toEqual({ status: 400, code: 'INVALID_OTP' });
        expect((await post('change-email', cookie, { newEmail, otp: second })).status).toBe(200);
    });

    test('another reader can’t use it, nor can it move the account to another address', async () => {
        const cookie = await signUp('code-owner@example.com');
        const thief = await signUp('code-thief@example.com');
        const newEmail = 'code-owner-new@example.com';
        const otp = await askForCode(cookie, newEmail);

        expect(await post('change-email', thief, { newEmail, otp })).toEqual({ status: 400, code: 'INVALID_OTP' });
        expect(await post('change-email', cookie, { newEmail: 'unproven@example.com', otp })).toEqual({ status: 400, code: 'INVALID_OTP' });
        expect((await readUser(thief)).email).toBe('code-thief@example.com');
        expect((await post('change-email', cookie, { newEmail, otp })).status).toBe(200);
    });

    test('after 3 wrong codes even the right one fails with TOO_MANY_ATTEMPTS', async () => {
        const cookie = await signUp('code-guesser@example.com');
        const newEmail = 'code-guesser-new@example.com';
        const otp = await askForCode(cookie, newEmail);

        for (let attempt = 0; attempt < 3; attempt++)
            expect(await post('change-email', cookie, { newEmail, otp: wrongCode(otp) })).toEqual({ status: 400, code: 'INVALID_OTP' });

        expect(await post('change-email', cookie, { newEmail, otp })).toEqual({ status: 403, code: 'TOO_MANY_ATTEMPTS' });
        expect((await readUser(cookie)).email).toBe('code-guesser@example.com');
    });

    test('a code older than its lifetime fails with OTP_EXPIRED', async () => {
        const cookie = await signUp('slow@example.com');
        const otp = await askForCode(cookie, 'slow-new@example.com');

        setSystemTime(new Date(Date.now() + CODE_LIFETIME_MS + 1000));

        expect(await post('change-email', cookie, { newEmail: 'slow-new@example.com', otp })).toEqual({ status: 400, code: 'OTP_EXPIRED' });
    });

    test('an address taken in the meantime is said plainly, and the email stays', async () => {
        const cookie = await signUpVerified('beaten@example.com');
        const otp = await askForCode(cookie, 'contested@example.com');

        await signUp('contested@example.com');

        expect(await post('change-email', cookie, { newEmail: 'contested@example.com', otp })).toEqual({ status: 400, code: 'EMAIL_IN_USE' });
        expect((await readUser(cookie)).email).toBe('beaten@example.com');
        expect(noticesTo('beaten@example.com')).toBe(0);
    });

    // The library reads the session again after our check: a dropped connection on the first read must not skip the password.
    test('when the session can’t be read for the password check, no code is sent', async () => {
        const cookie = await signUp('dropped@example.com');
        const { internalAdapter } = await auth.$context;
        const dropped = spyOn(internalAdapter, 'findSession').mockRejectedValueOnce(new Error('connection terminated'));

        try {
            expect((await post('request-email-change', cookie, { newEmail: 'dropped-new@example.com' })).status).toBe(401);
        } finally {
            dropped.mockRestore();
        }

        expect(lastEmailTo('dropped-new@example.com')).toBeUndefined();
    });

    test('signed out, both answer 401', async () => {
        const body = { newEmail: 'nobody-new@example.com', password: PASSWORD, otp: '123456' };

        expect((await post('request-email-change', '', body)).status).toBe(401);
        expect((await post('change-email', '', body)).status).toBe(401);
    });

    test('in production the library’s own limit doesn’t cut in', async () => {
        const prodAuth = createInProduction();
        const ip = '203.0.113.30';
        const signedUp = await prodAuth.handler(signInRequest('crowded@example.com', ip, 'sign-up/email', { name: 'Ada' }));
        const cookie = cookieFrom(signedUp.headers);
        const newEmail = 'crowded-new@example.com';

        for (let i = 0; i < 4; i += 1) {
            expect(await post('request-email-change', cookie, { newEmail, password: 'not my password' }, prodAuth, ip)).toEqual({ status: 400, code: 'INVALID_PASSWORD' });
            expect(await post('change-email', cookie, { newEmail, otp: '123456' }, prodAuth, ip)).toEqual({ status: 400, code: 'INVALID_OTP' });
        }
    });
});

describe('untrusted return addresses', () => {
    test('a reset request whose redirectTo is on an untrusted site is refused', async () => {
        await signUp('phished@example.com');

        const res = await auth.handler(
            new Request('http://localhost:4000/api/auth/request-password-reset', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000' },
                body: JSON.stringify({ email: 'phished@example.com', redirectTo: 'https://evil.example/reset-password' }),
            }),
        );

        expect(res.status).toBe(403);
        expect(await res.json()).toMatchObject({ code: 'INVALID_REDIRECT_URL' });
        expect(lastEmailTo('phished@example.com')?.text ?? '').not.toContain('evil.example');
    });
});

describe("Better Auth's log lines", () => {
    // Everything logged or printed while `run` runs, as the terminal would show it; anything printed straight to the
    // console fails the test, since it skips the logger.
    async function printedDuring(run: () => Promise<unknown>): Promise<string> {
        const output = recordOutput();

        try {
            await run();
        } finally {
            mock.restore();
        }

        expect(output.printed).toEqual([]);

        return output.logged.join('\n');
    }

    test('an error passed as the message is described, never printed with its SQL values', async () => {
        // /list-sessions logs the caught error itself as the message (better-auth session.mjs).
        const failure = new DrizzleQueryError('select * from sessions where user_id = $1', ['secret@example.com'], new Error('boom'));
        const printed = await printedDuring(async () => auth.options.logger.log('error', failure));

        expect(printed).not.toContain('secret@example.com');
        expect(printed).toContain('Better Auth: DrizzleQueryError (query and values hidden)');
    });

    test('signing up with an existing email never prints the email', async () => {
        await auth.api.signUpEmail({ body: { email: 'twice-secret@example.com', password: PASSWORD, name: 'Ada' } });

        const printed = await printedDuring(() => auth.api.signUpEmail({ body: { email: 'twice-secret@example.com', password: PASSWORD, name: 'Ada' } }).catch(() => null));

        expect(printed).not.toContain('twice-secret@example.com');
    });

    test('a refused name and a wrong password are never printed', async () => {
        const cookie = await signUp('quiet@example.com');
        const headers = new Headers({ cookie });
        const printed = await printedDuring(async () => {
            await auth.api.updateUser({ body: { name: 'Secret\nName' }, headers }).catch(() => null);
            await auth.api.changePassword({ body: { currentPassword: 'secret guess', newPassword: NEW_PASSWORD }, headers }).catch(() => null);
        });

        expect(printed).not.toMatch(/secret/i);
    });

    test('a changed email prints no address, password or code, whether it works or not', async () => {
        const headers = new Headers({ cookie: await signUpVerified('hush@example.com') });
        const newEmail = 'hush-new@example.com';
        const ask = (body: { newEmail: string; password: string }) => auth.api.requestEmailChangeEmailOTP({ body, headers }).catch(() => null);

        const printed = await printedDuring(async () => {
            await ask({ newEmail, password: 'hush guess' });
            await ask({ newEmail: 'hush@example.com', password: PASSWORD });
            await ask({ newEmail: 'hush', password: PASSWORD });
            await ask({ newEmail, password: PASSWORD });
            await auth.api.changeEmailEmailOTP({ body: { newEmail, otp: wrongCode(codeFor(newEmail)!) }, headers }).catch(() => null);
            await auth.api.changeEmailEmailOTP({ body: { newEmail, otp: codeFor(newEmail)! }, headers });
        });

        expect(printed).not.toMatch(/hush|horse/i);
        expect(printed).not.toContain(codeFor(newEmail)!);
    });
});
