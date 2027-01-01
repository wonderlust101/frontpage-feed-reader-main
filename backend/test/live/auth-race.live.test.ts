// An account taken back, or its password reset, while somebody with the old password keeps sending requests, on real Postgres:
// PGlite has one connection, so there the two can't truly run at once. Local Docker db only, never Neon:
//   RACE_TEST_DATABASE_URL=postgres://frontpage:frontpage@localhost:5432/frontpage bun run test:race

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { eq, inArray, like } from 'drizzle-orm';
import { createApp } from '../../src/app';
import { createDatabase } from '../../src/db';
import type { Email } from '../../src/lib/email';
import { accounts, sessions, users, verifications } from '../../src/modules/auth/auth.schema';
import { createAuth } from '../../src/modules/auth/auth.service';
import { newVisitor, SITE_ORIGIN } from '../helpers/test-app';
import { startTestServer } from '../helpers/test-server';

const DATABASE_URL = process.env.RACE_TEST_DATABASE_URL ?? '';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);
const ROUNDS = 25;
const PASSWORD = 'correct horse battery staple';
const THIEFS_PASSWORD = 'a password only the thief knows';

describe.skipIf(!process.env.LIVE_FEEDS)('live: keeping somebody out on real Postgres', () => {
    const sentEmails: Email[] = [];
    const run = crypto.randomUUID().slice(0, 8);
    let database: ReturnType<typeof createDatabase>;
    let server: Awaited<ReturnType<typeof startTestServer>>;

    beforeAll(async () => {
        if (!DATABASE_URL)
            return;

        if (!LOCAL_HOSTS.has(new URL(DATABASE_URL).hostname))
            throw new Error('RACE_TEST_DATABASE_URL must point at the local Docker Postgres (localhost), never Neon');

        database = createDatabase(DATABASE_URL);
        server = await startTestServer(createApp({
            db: database.db,
            auth: createAuth(database.db, async (email) => {
                sentEmails.push(email);
            }),
        }));
    });

    afterAll(async () => {
        await database?.db.delete(users).where(like(users.email, `%-${run}@example.com`));
        await server?.close();
        await database?.close();
    });

    async function post(path: string, body: object, cookie = '') {
        const res = await fetch(`${server.url}/api/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: SITE_ORIGIN, Cookie: cookie, 'X-Real-IP': newVisitor() }, body: JSON.stringify(body) });

        return { status: res.status, body: (await res.json()) as { user?: { id: string }; passwordToken?: string }, cookie: res.headers.getSetCookie().map((line) => line.split(';')[0]).join('; ') };
    }

    const mailTo = (to: string, pattern: RegExp) => sentEmails.filter((email) => email.to === to).flatMap(({ text }) => pattern.exec(text)?.[1] ?? []);

    test.skipIf(!DATABASE_URL)('a reset leaves out whoever still has the old password, whatever they had on its way', async () => {
        for (let round = 0; round < ROUNDS; round++) {
            const email = `reset-${round}-${run}@example.com`;
            const id = (await post('auth/sign-up/email', { email, password: PASSWORD, name: 'Ada' })).body.user!.id;
            const other = (await post('auth/sign-in/email', { email, password: PASSWORD })).cookie;

            await post('auth/request-password-reset', { email });

            const token = mailTo(email, /reset-password\?token=([\w-]+)/).at(-1);
            const rush = [
                ...[0, 15, 30, 45].map((ms) => Bun.sleep(ms).then(() => post('auth/sign-in/email', { email, password: PASSWORD }))),
                post(`auth/change-password?reader=${id}`, { currentPassword: PASSWORD, newPassword: THIEFS_PASSWORD, revokeOtherSessions: true }, other),
            ];

            // At another point of theirs each round.
            await Bun.sleep(round * 5);
            expect((await post('auth/reset-password', { newPassword: 'one the owner picks', token })).status).toBe(200);
            await Promise.all(rush);

            expect(await database.db.select().from(sessions).where(eq(sessions.userId, id))).toEqual([]);
            expect((await post('auth/sign-in/email', { email, password: 'one the owner picks' })).status).toBe(200);
            expect((await post('auth/sign-in/email', { email, password: THIEFS_PASSWORD })).status).toBe(401);
        }
    }, 60_000);

    test.skipIf(!DATABASE_URL)('whatever was on its way, the owner has the account and nobody else a way in', async () => {
        for (let round = 0; round < ROUNDS; round++) {
            const [email, inbox, next] = ['owner', 'thief', 'next'].map((who) => `${who}-${round}-${run}@example.com`) as [string, string, string];
            const owner = await post('auth/sign-up/email', { email, password: PASSWORD, name: 'Ada' });
            const id = owner.body.user!.id;
            const move = (to: string, cookie: string) => post(`auth/email-otp/change-email?reader=${id}`, { newEmail: to, otp: mailTo(to, /\b(\d{6})\b/).at(-1) }, cookie);

            await post('auth/email-otp/verify-email', { email, otp: mailTo(email, /\b(\d{6})\b/).at(-1) }, owner.cookie);

            const thief = (await post('auth/sign-in/email', { email, password: PASSWORD })).cookie;

            await post(`auth/email-otp/request-email-change?reader=${id}`, { newEmail: inbox, password: PASSWORD }, thief);
            expect((await move(inbox, thief)).status).toBe(200);
            await post(`auth/email-otp/request-email-change?reader=${id}`, { newEmail: next, password: PASSWORD }, thief);

            // A few milliseconds later each round, so the button lands at every point of theirs.
            const rush = [
                post('auth/sign-in/email', { email: inbox, password: PASSWORD }),
                post('auth/request-password-reset', { email: inbox }),
                move(next, thief),
                post(`auth/change-password?reader=${id}`, { currentPassword: PASSWORD, newPassword: THIEFS_PASSWORD, revokeOtherSessions: true }, thief),
            ];

            await Bun.sleep(round * 5);

            const undone = await post('email-undo', { token: mailTo(email, /undo-email-change#token=([\w-]+)/).at(-1) });

            await Promise.all(rush);

            const mailedResets = [inbox, next].flatMap((to) => mailTo(to, /reset-password\?token=([\w-]+)/)).map((token) => `reset-password:${token}`);

            expect(undone.status).toBe(200);
            expect(await database.db.select({ email: users.email }).from(users).where(eq(users.id, id))).toEqual([{ email }]);
            expect(await database.db.select().from(sessions).where(eq(sessions.userId, id))).toEqual([]);
            expect(await database.db.select().from(accounts).where(eq(accounts.userId, id))).toEqual([]);
            expect(await database.db.select().from(verifications).where(inArray(verifications.identifier, ['', ...mailedResets]))).toEqual([]);
            expect((await post('auth/reset-password', { newPassword: 'one the owner picks', token: undone.body.passwordToken })).status).toBe(200);
            expect((await post('auth/sign-in/email', { email, password: 'one the owner picks' })).status).toBe(200);
        }
    }, 60_000);

    test.skipIf(!DATABASE_URL)('once the account is back, a delete that was on its way deletes nothing', async () => {
        for (let round = 0; round < ROUNDS; round++) {
            const [email, inbox] = ['back', 'robber'].map((who) => `${who}-${round}-${run}@example.com`) as [string, string];
            const owner = await post('auth/sign-up/email', { email, password: PASSWORD, name: 'Ada' });
            const id = owner.body.user!.id;

            await post('auth/email-otp/verify-email', { email, otp: mailTo(email, /\b(\d{6})\b/).at(-1) }, owner.cookie);

            const thief = (await post('auth/sign-in/email', { email, password: PASSWORD })).cookie;

            await post(`auth/email-otp/request-email-change?reader=${id}`, { newEmail: inbox, password: PASSWORD }, thief);
            await post(`auth/email-otp/change-email?reader=${id}`, { newEmail: inbox, otp: mailTo(inbox, /\b(\d{6})\b/).at(-1) }, thief);

            const late = post(`auth/delete-user?reader=${id}`, { password: PASSWORD }, thief);

            await Bun.sleep(round * 4);

            const undone = await post('email-undo', { token: mailTo(email, /undo-email-change#token=([\w-]+)/).at(-1) });
            const isDeleted = (await late).status === 200;

            // One that was first leaves nothing to take back.
            expect(undone.status).toBe(isDeleted ? 404 : 200);
            expect(await database.db.select({ email: users.email }).from(users).where(eq(users.id, id))).toEqual(isDeleted ? [] : [{ email }]);
        }
    }, 60_000);

    test.skipIf(!DATABASE_URL)('an unconfirmed account that leaves the old address at that moment is in nobody\'s way', async () => {
        const [email, inbox, next] = ['held', 'holder', 'left'].map((who) => `${who}-${run}@example.com`) as [string, string, string];
        const owner = await post('auth/sign-up/email', { email, password: PASSWORD, name: 'Ada' });
        const id = owner.body.user!.id;
        const { cookie } = await post('auth/email-otp/verify-email', { email, otp: mailTo(email, /\b(\d{6})\b/).at(-1) }, owner.cookie);

        await post(`auth/email-otp/request-email-change?reader=${id}`, { newEmail: inbox, password: PASSWORD }, cookie);
        await post(`auth/email-otp/change-email?reader=${id}`, { newEmail: inbox, otp: mailTo(inbox, /\b(\d{6})\b/).at(-1) }, cookie);

        const other = (await post('auth/sign-up/email', { email, password: PASSWORD, name: 'Bea' })).body.user!.id;
        let undone: ReturnType<typeof post> | undefined;

        await database.db.transaction(async (tx) => {
            await tx.update(users).set({ email: next }).where(eq(users.id, other));
            undone = post('email-undo', { token: mailTo(email, /undo-email-change#token=([\w-]+)/).at(-1), deletesNewAccount: true });
            // It reaches the account that is being moved, and waits there.
            await Bun.sleep(300);
        });

        expect((await undone)?.status).toBe(200);

        const both = await database.db.select({ id: users.id, email: users.email }).from(users).where(inArray(users.id, [id, other])).orderBy(users.email);

        expect(both).toEqual([{ id, email }, { id: other, email: next }]);
    });
});
