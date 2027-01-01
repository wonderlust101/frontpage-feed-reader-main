// "Wasn't you?": the link in the email to the old address gives the account back to whoever has that inbox. Each test plays
// a thief who knows the password.

import { afterAll, afterEach, beforeAll, describe, expect, setSystemTime, spyOn, test } from 'bun:test';
import { EMAIL_UNDO_DAYS, OLD_EMAIL_DAYS } from '@frontpage/shared';
import { eq, like, sql } from 'drizzle-orm';
import { logger } from '../../../src/config/logger';
import type { Email } from '../../../src/lib/email';
import { sessions, users, verifications } from '../../../src/modules/auth/auth.schema';
import { holdNextQuery } from '../../helpers/hold-query';
import { SITE_ORIGIN, startTestApp, type TestApp } from '../../helpers/test-app';

const PASSWORD = 'correct horse battery staple';
const THIEFS_PASSWORD = 'a password only the thief knows';
const OWNERS_NEW_PASSWORD = 'one the owner picks afterwards';
const DAY_MS = 24 * 60 * 60 * 1000;
const NOTICE = 'Your Frontpage email was changed';

let server: TestApp;
let visitors = 0;
const sentEmails: Email[] = [];

beforeAll(async () => {
    server = await startTestApp(async (email) => {
        sentEmails.push(email);
    });
});

afterAll(async () => {
    await server.close();
});

afterEach(() => {
    setSystemTime();
});

async function post(path: string, body: unknown, cookie = '', ip = `203.0.113.${++visitors % 250}`) {
    const res = await fetch(`${server.url}/api/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: SITE_ORIGIN, Cookie: cookie, 'X-Real-IP': ip },
        body: JSON.stringify(body),
    });
    const sent = (await res.json()) as { code?: string; error?: { code: string }; email?: string; passwordToken?: string; user?: { id: string } };

    return { status: res.status, body: sent, code: sent.error?.code ?? sent.code, cookie: res.headers.getSetCookie().map((line) => line.split(';')[0]).join('; ') };
}

const lastEmail = (to: string, subject?: string) => sentEmails.filter((email) => email.to === to && (!subject || email.subject === subject)).at(-1);

const codeTo = (to: string) => lastEmail(to)!.text.match(/\b\d{6}\b/)![0];

// The token in the newest notice to this address, or undefined when the notice has no link.
const undoTokenTo = (to: string) => lastEmail(to, NOTICE)!.text.match(/\/undo-email-change#token=([\w-]+)/)?.[1];

const undo = (token: unknown, ip?: string) => post('email-undo', { token }, '', ip);

const daysFromNow = (days: number) => new Date(Date.now() + days * DAY_MS + 1000);

const isSignedIn = async (cookie: string) => (await fetch(`${server.url}/api/categories`, { headers: { Cookie: cookie } })).status === 200;

const signIn = (email: string, password: string) => post('auth/sign-in/email', { email, password });

const canSignIn = async (email: string, password: string) => (await signIn(email, password)).status === 200;

async function readUser(id: string) {
    const [user] = await server.db.select({ email: users.email, emailVerified: users.emailVerified }).from(users).where(eq(users.id, id));

    return user;
}

// An account, and a thief signed in to it on another device.
async function robbedReader(name: string, { isConfirmed = true } = {}) {
    const email = `${name}@example.com`;
    const owner = await post('auth/sign-up/email', { email, password: PASSWORD, name: 'Ada' });

    if (isConfirmed)
        await post('auth/email-otp/verify-email', { email, otp: codeTo(email) }, owner.cookie);

    return { id: owner.body.user!.id, email, owner: (await signIn(email, PASSWORD)).cookie, thief: (await signIn(email, PASSWORD)).cookie };
}

async function moveEmail(id: string, cookie: string, newEmail: string, password = PASSWORD) {
    expect((await post(`auth/email-otp/request-email-change?reader=${id}`, { newEmail, password }, cookie)).status).toBe(200);
    expect((await post(`auth/email-otp/change-email?reader=${id}`, { newEmail, otp: codeTo(newEmail) }, cookie)).status).toBe(200);
}

describe('POST /api/email-undo', () => {
    test('gives the account back after a thief moved the email, changed the password and signed the owner out', async () => {
        const { id, email, owner, thief } = await robbedReader('locked-out');
        const inbox = 'thief@example.com';

        await moveEmail(id, thief, inbox);

        const changed = await post(`auth/change-password?reader=${id}`, { currentPassword: PASSWORD, newPassword: THIEFS_PASSWORD, revokeOtherSessions: true }, thief);

        expect(changed.status).toBe(200);
        expect(await isSignedIn(owner)).toBe(false);

        // What else the thief could come back with: a reset link, and a code for one more address.
        await post('auth/request-password-reset', { email: inbox });

        const resetToken = lastEmail(inbox)!.text.match(/token=([\w-]+)/)![1];

        await post(`auth/email-otp/request-email-change?reader=${id}`, { newEmail: 'thief-2@example.com', password: THIEFS_PASSWORD }, changed.cookie);

        const undone = await undo(undoTokenTo(email));

        expect([undone.status, undone.body.email]).toEqual([200, email]);
        expect(await readUser(id)).toEqual({ email, emailVerified: true });
        expect(await isSignedIn(changed.cookie)).toBe(false);
        expect(await canSignIn(email, THIEFS_PASSWORD)).toBe(false);
        expect(await canSignIn(inbox, THIEFS_PASSWORD)).toBe(false);
        expect((await post('auth/reset-password', { newPassword: THIEFS_PASSWORD, token: resetToken })).code).toBe('INVALID_TOKEN');
        expect(await server.db.select().from(verifications).where(like(verifications.identifier, `change-email-otp-${id}:%`))).toEqual([]);

        // Then the owner chooses a password, and is in.
        expect((await post('auth/reset-password', { newPassword: OWNERS_NEW_PASSWORD, token: undone.body.passwordToken })).status).toBe(200);
        expect(await canSignIn(email, OWNERS_NEW_PASSWORD)).toBe(true);
    });

    test('works once, also when pressed twice at the same moment', async () => {
        const { id, email, thief } = await robbedReader('once');

        await moveEmail(id, thief, 'thief-d@example.com');

        const token = undoTokenTo(email);
        const answers = await Promise.all([undo(token), undo(token)]);

        expect(answers.map(({ status }) => status).sort()).toEqual([200, 404]);
        expect((await undo(token)).code).toBe('undo_link_invalid');
    });

    test(`works for ${EMAIL_UNDO_DAYS} days`, async () => {
        const { id, email, thief } = await robbedReader('late');

        await moveEmail(id, thief, 'thief-e@example.com');

        const token = undoTokenTo(email);

        setSystemTime(daysFromNow(EMAIL_UNDO_DAYS));
        expect((await undo(token)).code).toBe('undo_link_invalid');
        setSystemTime(new Date(Date.now() - 60_000));
        expect((await undo(token)).status).toBe(200);
    });

    test('moved, moved back and moved again: the newest link to the address works', async () => {
        const { id, email, owner, thief } = await robbedReader('again');

        await moveEmail(id, thief, 'thief-f@example.com');

        const first = undoTokenTo(email);

        await moveEmail(id, owner, email);
        await moveEmail(id, thief, 'thief-g@example.com');

        expect((await undo(first)).code).toBe('undo_link_invalid');
        expect((await undo(undoTokenTo(email))).status).toBe(200);
    });

    test('an account started with the old address since, and never confirmed, goes only when asked', async () => {
        const { id, email, thief } = await robbedReader('squatted');

        await moveEmail(id, thief, 'thief-h@example.com');

        const other = (await post('auth/sign-up/email', { email, password: THIEFS_PASSWORD, name: 'Not Ada' })).body.user!.id;
        const token = undoTokenTo(email);
        const asked = await undo(token);

        expect([asked.status, asked.code]).toEqual([409, 'old_email_started']);
        expect(await readUser(other)).toBeDefined();

        expect((await post('email-undo', { token, deletesNewAccount: true })).status).toBe(200);
        expect((await readUser(id))?.email).toBe(email);
        expect(await readUser(other)).toBeUndefined();
    });

    test('one the owner confirmed stays: the answer says why, and the link works once it is gone', async () => {
        const { id, email, thief } = await robbedReader('started-over');

        await moveEmail(id, thief, 'thief-i@example.com');

        const fresh = await post('auth/sign-up/email', { email, password: PASSWORD, name: 'Ada' });

        await post('auth/email-otp/verify-email', { email, otp: codeTo(email) }, fresh.cookie);

        // Asking for it to go changes nothing.
        const refused = await post('email-undo', { token: undoTokenTo(email), deletesNewAccount: true });

        expect([refused.status, refused.code]).toEqual([409, 'old_email_taken']);
        expect((await readUser(id))?.email).toBe('thief-i@example.com');

        await server.db.delete(users).where(eq(users.id, fresh.body.user!.id));
        expect((await undo(undoTokenTo(email))).status).toBe(200);
    });

    test('a deleted account can’t come back', async () => {
        const { id, email, thief } = await robbedReader('deleted');

        await moveEmail(id, thief, 'thief-j@example.com');

        const token = undoTokenTo(email);

        expect((await post(`auth/delete-user?reader=${id}`, { password: PASSWORD }, thief)).status).toBe(200);
        expect((await undo(token)).code).toBe('undo_link_invalid');
        expect(await server.db.select().from(verifications).where(like(verifications.identifier, `%${id}%`))).toEqual([]);
    });

    test('an old address that was never confirmed gets no link: it may be a stranger’s', async () => {
        const email = 'never-confirmed@example.com';
        const reader = await post('auth/sign-up/email', { email, password: PASSWORD, name: 'Ada' });
        const { id } = reader.body.user!;

        await moveEmail(id, reader.cookie, 'confirmed-later@example.com');

        expect(lastEmail(email, NOTICE)).toBeUndefined();

        // Remembered all the same, as the older address, with nothing that opens it.
        const [row] = await server.db.select().from(verifications).where(like(verifications.identifier, `undo-email-change-${id}:%`));

        expect(row?.value).toBe('reserved');
    });

    test('the link can’t be read from the database, or from the logs', async () => {
        const { id, email, thief } = await robbedReader('unlogged');
        const lines = (['debug', 'info', 'warn', 'error'] as const).map((level) => spyOn(logger, level));

        try {
            await moveEmail(id, thief, 'thief-k@example.com');

            const token = undoTokenTo(email)!;
            const stored = await server.db.select().from(verifications).where(like(verifications.identifier, `undo-email-change-${id}:%`));

            expect(stored).toHaveLength(1);
            expect(JSON.stringify(stored)).not.toContain(token);
            expect((await undo(token)).status).toBe(200);

            const logged = JSON.stringify(lines.map((line) => line.mock.calls));

            expect(logged).not.toContain(token);
            expect(logged).not.toContain(email);
        } finally {
            lines.forEach((line) => line.mockRestore());
        }
    });

    test('when the link can’t be stored the email still changes, and the notice has the steps instead', async () => {
        const { id, email, thief } = await robbedReader('no-link');
        const logged = spyOn(logger, 'error').mockImplementation(() => {});

        await server.db.execute(sql`create function refuse() returns trigger language plpgsql as $$ begin raise exception 'refused'; end $$`);
        await server.db.execute(sql`create trigger refuse before update on verifications for each row when (old.identifier like 'undo-email-change-%') execute function refuse()`);

        try {
            await moveEmail(id, thief, 'thief-l@example.com');

            expect(undoTokenTo(email)).toBeUndefined();
            expect(lastEmail(email, NOTICE)!.text).toContain('Open Settings, then Account.');
            expect(logged).toHaveBeenCalledWith({ error: expect.any(String) }, 'Undo link not made');
        } finally {
            await server.db.execute(sql`drop function refuse cascade`);
            logged.mockRestore();
        }
    });

    test.each([[undefined], [''], [42], ['nope'], ['%'], ['x'.repeat(5000)], ['a\u0000b']])('a token that can’t be one is refused: %p', async (token) => {
        const { status } = await undo(token);

        expect([400, 404]).toContain(status);
    });

    test('a visitor gets 10 tries in 10 minutes', async () => {
        const ip = '198.51.100.7';

        for (let round = 0; round < 10; round++)
            expect((await undo('guess', ip)).status).toBe(404);

        expect((await undo('guess', ip)).code).toBe('rate_limited');
        expect((await undo('guess', '198.51.100.8')).status).toBe(404);
    });
});

// A thief's inbox is an address the account left too, once the owner has put things right.
describe('which address wins', () => {
    test('an older one, over all that came after it', async () => {
        const { id, email, thief } = await robbedReader('moved-twice');

        await moveEmail(id, thief, 'thief-a@example.com');
        await moveEmail(id, thief, 'thief-b@example.com');

        const thiefsLink = undoTokenTo('thief-a@example.com');

        // Theirs takes nothing from the owner's.
        expect((await undo(thiefsLink)).status).toBe(200);
        expect((await undo(undoTokenTo(email))).status).toBe(200);
        expect((await readUser(id))?.email).toBe(email);
    });

    test('the owner’s link ends the ones that were sent after it', async () => {
        const { id, email, thief } = await robbedReader('ends-newer');

        await moveEmail(id, thief, 'thief-m@example.com');
        await moveEmail(id, thief, 'thief-n@example.com');

        const thiefsLink = undoTokenTo('thief-m@example.com');

        expect((await undo(undoTokenTo(email))).status).toBe(200);
        expect((await undo(thiefsLink)).code).toBe('undo_link_invalid');
    });

    test.each([
        ['at once', 'soon', true, 0],
        ['after the links have ended', 'later', true, EMAIL_UNDO_DAYS + 1],
        ['by an owner who never confirmed the address', 'unconfirmed', false, 0],
    ])('put right in Settings %s: no inbox it was moved to gets a link, or keeps one', async (_case, name, isConfirmed, days) => {
        const { id, email, owner, thief } = await robbedReader(`right-${name}`, { isConfirmed });
        const [first, second] = [`first-${name}@example.com`, `second-${name}@example.com`];

        await moveEmail(id, thief, first);
        await moveEmail(id, thief, second);
        setSystemTime(daysFromNow(days));
        await moveEmail(id, owner, email);

        expect(lastEmail(second, NOTICE)!.text).toContain('Open Settings, then Account.');
        expect(undoTokenTo(second)).toBeUndefined();
        expect((await undo(undoTokenTo(first))).code).toBe('undo_link_invalid');
        expect((await readUser(id))?.email).toBe(email);
    });

    test('a reader who changed it themselves is protected at the new address too', async () => {
        const { id, email, owner, thief } = await robbedReader('moved-house');

        await moveEmail(id, owner, 'new-house@example.com');
        await moveEmail(id, thief, 'thief-o@example.com');

        expect((await undo(undoTokenTo('new-house@example.com'))).body.email).toBe('new-house@example.com');
        // The first address is older still, and keeps its link.
        expect((await undo(undoTokenTo(email))).status).toBe(200);
    });

    test(`an address is forgotten ${OLD_EMAIL_DAYS} days after the account left it`, async () => {
        const { id, email, thief } = await robbedReader('forgotten');

        await moveEmail(id, thief, 'thief-p@example.com');
        setSystemTime(daysFromNow(OLD_EMAIL_DAYS));
        await moveEmail(id, (await signIn('thief-p@example.com', PASSWORD)).cookie, 'thief-q@example.com');

        const rows = await server.db.select({ identifier: verifications.identifier }).from(verifications).where(like(verifications.identifier, `undo-email-change-${id}:%`));

        expect(rows.map(({ identifier }) => identifier)).toEqual([`undo-email-change-${id}:thief-p@example.com`]);
        expect((await undo(undoTokenTo(email))).code).toBe('undo_link_invalid');
    });
});

// Each was on its way when the owner pressed the button, and arrives after it.
describe('a request the take-back overtakes', () => {
    // Its last look before the switch: that nobody has the new address.
    const lastLookFor = (address: string) => (text: string, values: unknown[]) => text.includes('from "users"') && values.includes(address);

    test('moving the email once more changes nothing', async () => {
        const { id, email, thief } = await robbedReader('late-move');
        const next = 'thief-late-2@example.com';

        await moveEmail(id, thief, 'thief-late-1@example.com');
        await post(`auth/email-otp/request-email-change?reader=${id}`, { newEmail: next, password: PASSWORD }, thief);

        const held = await holdNextQuery(server.db, lastLookFor(next), () => post(`auth/email-otp/change-email?reader=${id}`, { newEmail: next, otp: codeTo(next) }, thief));
        const undone = await undo(undoTokenTo(email));

        expect(await held.release()).toMatchObject({ status: 401 });
        expect((await readUser(id))?.email).toBe(email);
        expect((await post('auth/reset-password', { newPassword: OWNERS_NEW_PASSWORD, token: undone.body.passwordToken })).status).toBe(200);
    });

    test('moving the email, with the owner putting it right in Settings meanwhile', async () => {
        const { id, email, owner, thief } = await robbedReader('late-settings');
        const next = 'thief-late-5@example.com';

        await moveEmail(id, thief, 'thief-late-4@example.com');
        await post(`auth/email-otp/request-email-change?reader=${id}`, { newEmail: next, password: PASSWORD }, thief);

        const held = await holdNextQuery(server.db, lastLookFor(next), () => post(`auth/email-otp/change-email?reader=${id}`, { newEmail: next, otp: codeTo(next) }, thief));

        await moveEmail(id, owner, email);

        expect(await held.release()).toMatchObject({ status: 401 });
        expect((await readUser(id))?.email).toBe(email);
    });

    test('moving the email, from an address the account had back already', async () => {
        const { id, email, owner, thief } = await robbedReader('late-again');
        const next = 'thief-late-7@example.com';

        await moveEmail(id, thief, 'thief-late-6@example.com');
        await moveEmail(id, owner, email);
        await post(`auth/email-otp/request-email-change?reader=${id}`, { newEmail: next, password: PASSWORD }, thief);

        const held = await holdNextQuery(server.db, lastLookFor(next), () => post(`auth/email-otp/change-email?reader=${id}`, { newEmail: next, otp: codeTo(next) }, thief));

        expect((await undo(undoTokenTo(email))).status).toBe(200);
        expect(await held.release()).toMatchObject({ status: 401 });
        expect((await readUser(id))?.email).toBe(email);
    });

    test('moving the email leaves nothing to write once the link is out', async () => {
        const { id, email, thief } = await robbedReader('one-step');
        const held = await holdNextQuery(server.db, (text) => text.startsWith('update "users"'), () => moveEmail(id, thief, 'thief-late-8@example.com'));

        expect((await undo(undoTokenTo(email))).status).toBe(200);
        await held.release();
        expect((await readUser(id))?.email).toBe(email);
    });

    test('moving the email takes nothing from the owner afterwards: they can still choose a password', async () => {
        const { id, email, thief } = await robbedReader('late-cancel');

        await moveEmail(id, thief, 'thief-late-10@example.com');

        const held = await holdNextQuery(server.db, (text, values) => text.startsWith('delete from "verifications"') && values.includes(id), () => moveEmail(id, thief, 'thief-late-9@example.com'));
        const undone = await undo(undoTokenTo(email));

        await held.release();
        expect((await post('auth/reset-password', { newPassword: OWNERS_NEW_PASSWORD, token: undone.body.passwordToken })).status).toBe(200);
    });

    test('a reset link never leaves', async () => {
        const { id, email, thief } = await robbedReader('late-reset');
        const inbox = 'thief-late-3@example.com';

        await moveEmail(id, thief, inbox);

        const held = await holdNextQuery(server.db, (text, values) => text.startsWith('insert into "verifications"') && values.some((value) => String(value).startsWith('reset-password:')), () => post('auth/request-password-reset', { email: inbox }));

        expect((await undo(undoTokenTo(email))).status).toBe(200);
        await held.release();
        expect(lastEmail(inbox)!.subject).not.toBe('Reset your Frontpage password');
    });

    test.each([
        ['a sign-in', 'late-sign-in', (_id: string, inbox: string) => signIn(inbox, PASSWORD)],
        ['a password change', 'late-password', (id: string, _inbox: string, thief: string) => post(`auth/change-password?reader=${id}`, { currentPassword: PASSWORD, newPassword: THIEFS_PASSWORD, revokeOtherSessions: true }, thief)],
    ])('%s leaves nobody signed in', async (_case, name, start) => {
        const { id, email, thief } = await robbedReader(name);
        const inbox = `thief-${name}@example.com`;

        await moveEmail(id, thief, inbox);

        const held = await holdNextQuery(server.db, (text) => text.startsWith('insert into "sessions"'), () => start(id, inbox, thief));

        expect((await undo(undoTokenTo(email))).status).toBe(200);

        const late = await held.release();

        expect(late.status).toBe(401);
        expect(await isSignedIn(late.cookie)).toBe(false);
        expect(await server.db.select().from(sessions).where(eq(sessions.userId, id))).toEqual([]);
    });

    test('a reset link that was spent already sets no password', async () => {
        const { id, email, thief } = await robbedReader('late-spent');
        const inbox = 'thief-late-11@example.com';

        await moveEmail(id, thief, inbox);
        await post('auth/request-password-reset', { email: inbox });

        const token = lastEmail(inbox)!.text.match(/token=([\w-]+)/)![1];
        const held = await holdNextQuery(server.db, (text) => text.startsWith('delete from "sessions"'), () => post('auth/reset-password', { newPassword: THIEFS_PASSWORD, token }));
        const undone = await undo(undoTokenTo(email));

        expect(undone.status).toBe(200);
        expect(await held.release()).toMatchObject({ status: 400, code: 'INVALID_TOKEN' });
        expect(await canSignIn(email, THIEFS_PASSWORD)).toBe(false);
        expect((await post('auth/reset-password', { newPassword: OWNERS_NEW_PASSWORD, token: undone.body.passwordToken })).status).toBe(200);
        expect(await canSignIn(email, OWNERS_NEW_PASSWORD)).toBe(true);
    });

    test('a delete whose password was checked already deletes nothing', async () => {
        const { id, email, thief } = await robbedReader('late-delete');

        await moveEmail(id, thief, 'thief-late-12@example.com');

        const gate = Promise.withResolvers<void>();
        const reached = Promise.withResolvers<void>();
        const begin = server.db.transaction.bind(server.db);
        const transaction = spyOn(server.db, 'transaction').mockImplementationOnce(async (...args) => {
            reached.resolve();
            await gate.promise;

            return begin(...args);
        });

        try {
            const late = post(`auth/delete-user?reader=${id}`, { password: PASSWORD }, thief);

            await reached.promise;
            expect((await undo(undoTokenTo(email))).status).toBe(200);
            gate.resolve();

            expect((await late).status).toBe(401);
            expect((await readUser(id))?.email).toBe(email);
        } finally {
            transaction.mockRestore();
        }
    });
});
