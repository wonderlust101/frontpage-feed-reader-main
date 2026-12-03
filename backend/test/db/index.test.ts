// The database module: createDatabase() builds a pool without connecting, and checkDatabase() reports a working
// database as connected and a failing one with the driver's message.

import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test';
import { checkDatabase, createDatabase } from '../../src/db';
import { createTestDb } from '../helpers/test-db';

let testDb: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
    testDb = await createTestDb();
});

afterAll(async () => {
    await testDb.close();
});

describe('createDatabase', () => {
    test('returns a database and a close function without connecting', async () => {
        const { db, close } = createDatabase('postgres://reader:secret@localhost:1/frontpage');

        expect(typeof db.select).toBe('function');
        await close();
    });
});

describe('checkDatabase', () => {
    test('answers connected when a query works', async () => {
        expect(await checkDatabase(testDb.db)).toEqual({ status: 'connected' });
    });

    test("answers error with the driver's message, which Drizzle wraps in `cause`", async () => {
        const failure = spyOn(testDb.db, 'execute').mockRejectedValueOnce(new Error('Failed query: select 1', { cause: new Error('boom') }));

        expect(await checkDatabase(testDb.db)).toEqual({ status: 'error', error: 'boom' });
        failure.mockRestore();
    });
});
