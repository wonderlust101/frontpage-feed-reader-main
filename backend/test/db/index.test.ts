// The database module: createDatabase() builds a pool without connecting, and checkDatabase() reports a working
// database as connected and a failing one described for the log.

import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test';
import { Pool } from 'pg';
import { logger } from '../../src/config/logger';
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

    test('a pool error is logged described, never with its Postgres message', async () => {
        const logged = spyOn(logger, 'error');
        const { db, close } = createDatabase('postgres://reader:secret@localhost:1/frontpage');
        const pool = '$client' in db ? db.$client : undefined;

        if (!(pool instanceof Pool))
            throw new Error('expected a node-postgres pool');

        pool.emit('error', Object.assign(new Error('terminating connection of reader secret@example.com'), { severity: 'FATAL', code: '57P01' }));

        const printed = JSON.stringify(logged.mock.calls);

        expect(printed).not.toContain('secret@example.com');
        expect(printed).toContain('PostgresError [57P01]');
        logged.mockRestore();
        await close();
    });
});

describe('checkDatabase', () => {
    test('answers connected when a query works', async () => {
        expect(await checkDatabase(testDb.db)).toEqual({ status: 'connected' });
    });

    test("answers error with the failure described, the driver's message (Drizzle's `cause`) included", async () => {
        const failure = spyOn(testDb.db, 'execute').mockRejectedValueOnce(new Error('Failed query: select 1', { cause: new Error('boom') }));

        expect(await checkDatabase(testDb.db)).toEqual({ status: 'error', error: expect.stringContaining('caused by: Error: boom') });
        failure.mockRestore();
    });
});
