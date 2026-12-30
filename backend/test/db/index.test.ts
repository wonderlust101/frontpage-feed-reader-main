// The database module: createDatabase() builds a pool without connecting, and checkDatabase() reports a working
// database as connected and a failing one described for the log.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test';
import { sql } from 'drizzle-orm';
import { Pool } from 'pg';
import { logger } from '../../src/config/logger';
import { checkDatabase, createDatabase } from '../../src/db';
import { startFakePostgres } from '../helpers/fake-postgres';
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
        expect('$client' in db && db.$client instanceof Pool ? db.$client.totalCount : null).toBe(0);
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

describe('a database that drops connections or stops answering', () => {
    let fake: Awaited<ReturnType<typeof startFakePostgres>>;
    let open: ReturnType<typeof createDatabase>;

    beforeEach(async () => {
        fake = await startFakePostgres();
        open = createDatabase(fake.url, { queryTimeoutMs: 200 });
    });

    afterEach(async () => {
        await open.close();
        await fake.stop();
        mock.restore();
    });

    const isWorking = async () => (await checkDatabase(open.db)).status === 'connected';

    // Nothing listens to a connection in use: without our listener the drop is an uncaught error, which ends the server.
    test('a connection lost in the middle of a transaction fails that transaction only, and is logged', async () => {
        const logged = spyOn(logger, 'error');

        fake.behave('drop after begin');

        await expect(open.db.transaction(async (tx) => {
            await Bun.sleep(50);
            await tx.execute(sql`select 1`);
        })).rejects.toThrow();
        expect(logged).toHaveBeenCalledWith({ error: expect.stringContaining('Connection terminated') }, 'Postgres connection error');

        fake.behave('answer');
        expect(await isWorking()).toBe(true);
    });

    test('more lost connections than the pool holds, each before its transaction began, leave the pool whole', async () => {
        fake.behave('drop at begin');

        for (let i = 0; i < 12; i++)
            await expect(open.db.transaction(async () => {})).rejects.toThrow();

        fake.behave('answer');
        expect(await isWorking()).toBe(true);
    });

    test('a query that gets no answer fails after its time limit, and so does a transaction; the next one gets a fresh connection', async () => {
        fake.behave('silent');

        expect(await isWorking()).toBe(false);
        await expect(open.db.transaction(async () => {})).rejects.toThrow();

        fake.behave('answer');

        const started = performance.now();

        expect(await isWorking()).toBe(true);
        expect(performance.now() - started).toBeLessThan(150);
    });

    test('a transaction that fails for a reason of its own keeps its connection for the next', async () => {
        const pool = '$client' in open.db ? (open.db.$client as Pool) : undefined;

        await expect(open.db.transaction(async () => {
            throw new Error('not today');
        })).rejects.toThrow('not today');

        expect(pool?.totalCount).toBe(1);
        expect(pool?.idleCount).toBe(1);
        expect(await open.db.transaction(async () => 'done')).toBe('done');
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
