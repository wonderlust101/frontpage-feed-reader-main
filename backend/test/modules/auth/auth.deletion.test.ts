import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { eq, sql } from 'drizzle-orm';
import { deleteReader } from '../../../src/modules/auth/auth.deletion';
import { accounts, sessions, users, verifications } from '../../../src/modules/auth/auth.schema';
import { categories } from '../../../src/modules/categories/categories.schema';
import { feeds } from '../../../src/modules/feeds/feeds.schema';
import { subscriptions } from '../../../src/modules/subscriptions/subscriptions.schema';
import { createTestDb } from '../../helpers/test-db';

const EXPIRES_AT = new Date('2100-01-01');
const CODE_KINDS = ['email-verification', 'sign-in', 'forget-password'];

let testDb: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
    testDb = await createTestDb();
});

afterAll(async () => {
    await testDb.close();
});

// A reader with a session, a password, a category, a subscription, an unused code of each kind, codes for two new emails,
// a reset link and one to take the account back.
async function addReader(name: string) {
    const { db } = testDb;
    const reader = { id: name, email: `${name}@example.com` };

    await db.insert(users).values({ ...reader, name });
    await db.insert(sessions).values({ id: name, token: name, userId: name, expiresAt: EXPIRES_AT });
    await db.insert(accounts).values({ id: name, accountId: name, providerId: 'credential', userId: name });

    const [category] = await db.insert(categories).values({ userId: name, name: 'News', slug: 'news', position: 0 }).returning();
    const [feed] = await db.insert(feeds).values({ url: `https://${name}.example.com/feed`, title: name }).returning();

    await db.insert(subscriptions).values({ userId: name, feedId: feed!.id, categoryId: category!.id, slug: name });
    await db.insert(verifications).values([
        ...CODE_KINDS.map((kind) => ({ id: `${kind}-${name}`, identifier: `${kind}-otp-${reader.email}`, value: '123456:0', expiresAt: EXPIRES_AT })),
        ...['a', 'b'].map((to) => ({ id: `change-${to}-${name}`, identifier: `change-email-otp-${reader.id}:${to}@example.com`, value: '123456:0', expiresAt: EXPIRES_AT })),
        { id: `reset-${name}`, identifier: `reset-password:${name}`, value: reader.id, expiresAt: EXPIRES_AT },
        { id: `undo-${name}`, identifier: `undo-email-change-${reader.id}:old-${name}@example.com`, value: 'a hash', expiresAt: EXPIRES_AT },
    ]);

    return reader;
}

// The ids of the one-time rows still stored for a reader.
async function verificationsOf(name: string) {
    const rows = await testDb.db.select({ id: verifications.id }).from(verifications);

    return rows.map((row) => row.id).filter((id) => id.endsWith(`-${name}`)).sort();
}

// Every column the database says references users, and what deleting a user does to its rows.
async function linksToUsers() {
    const { rows } = (await testDb.db.execute(sql`
        select k.table_name, k.column_name, r.delete_rule
        from information_schema.referential_constraints r
        join information_schema.key_column_usage k using (constraint_schema, constraint_name)
        join information_schema.constraint_column_usage u using (constraint_schema, constraint_name)
        where u.table_name = 'users'
    `)) as { rows: { table_name: string; column_name: string; delete_rule: string }[] };

    return rows;
}

// How many rows point at this reader, per "table.column" that references users.
async function rowsPointingAt(userId: string) {
    const { db } = testDb;
    const counts: Record<string, number> = {};

    for (const { table_name: table, column_name: column } of await linksToUsers()) {
        const { rows } = (await db.execute(sql`select count(*)::int as count from ${sql.identifier(table)} where ${sql.identifier(column)} = ${userId}`)) as { rows: { count: number }[] };

        counts[`${table}.${column}`] = rows[0]!.count;
    }

    return counts;
}

describe('deleteReader', () => {
    test('removes the reader, and answers true once', async () => {
        const reader = await addReader('once');

        expect(await deleteReader(testDb.db, reader)).toBe(true);
        expect(await deleteReader(testDb.db, reader)).toBe(false);
        expect(await testDb.db.select().from(users).where(eq(users.id, reader.id))).toEqual([]);
    });

    test('leaves no row of theirs in any table', async () => {
        const reader = await addReader('gone');
        const seeded = { 'sessions.user_id': 1, 'accounts.user_id': 1, 'categories.user_id': 1, 'subscriptions.user_id': 1 };

        expect(await rowsPointingAt(reader.id)).toMatchObject(seeded);
        // Any other rule, on a table added later, would keep a row or block the delete.
        expect((await linksToUsers()).filter((link) => link.delete_rule !== 'CASCADE')).toEqual([]);

        await deleteReader(testDb.db, reader);

        const left = Object.entries(await rowsPointingAt(reader.id));

        expect(left.length).toBeGreaterThanOrEqual(Object.keys(seeded).length);
        expect(left.filter(([, count]) => count > 0)).toEqual([]);
    });

    test("removes their unused codes and links, and nobody else's", async () => {
        const reader = await addReader('ada');

        await addReader('grandada');
        // Its id starts with the deleted reader's.
        await addReader('adam');

        await deleteReader(testDb.db, reader);

        expect(await verificationsOf('ada')).toEqual([]);
        expect(await verificationsOf('adam')).toHaveLength(CODE_KINDS.length + 4);
        expect(await verificationsOf('grandada')).toEqual(['change-a-grandada', 'change-b-grandada', 'email-verification-grandada', 'forget-password-grandada', 'reset-grandada', 'sign-in-grandada', 'undo-grandada']);
    });

    test('leaves an account that has another address by now', async () => {
        const reader = await addReader('moved');

        await expect(deleteReader(testDb.db, { ...reader, email: 'the-address-it-left@example.com' })).rejects.toMatchObject({ statusCode: 401 });
        expect(await testDb.db.select().from(users).where(eq(users.id, reader.id))).toHaveLength(1);
    });

    test('a failure puts everything back', async () => {
        const reader = await addReader('stuck');

        await testDb.db.execute(sql`create table blocker (user_id text references users (id) on delete restrict)`);
        await testDb.db.execute(sql`insert into blocker values (${reader.id})`);

        try {
            await expect(deleteReader(testDb.db, reader)).rejects.toThrow();
        } finally {
            // Another test expects no such table.
            await testDb.db.execute(sql`drop table blocker`);
        }

        expect(await testDb.db.select().from(users).where(eq(users.id, reader.id))).toHaveLength(1);
        expect(await testDb.db.select().from(sessions).where(eq(sessions.userId, reader.id))).toHaveLength(1);
        expect(await verificationsOf('stuck')).toEqual(['change-a-stuck', 'change-b-stuck', 'email-verification-stuck', 'forget-password-stuck', 'reset-stuck', 'sign-in-stuck', 'undo-stuck']);
    });
});
