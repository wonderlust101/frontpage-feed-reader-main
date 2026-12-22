import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { logger } from '../config/logger';
import { describeError } from '../lib/error-code';
import * as schema from './schema';
import type { DbStatus } from '@frontpage/shared';

/** Any Drizzle database with our schema: the node-postgres pool in the server, or PGlite in tests (createTestDb()). */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/**
 * Creates the server's database: one node-postgres connection pool for the server's lifetime, on Neon's pooled URL.
 * `server.ts` calls it once and hands the database to everything that needs it.
 *
 * @param url - The pooled `DATABASE_URL`.
 * @returns The database, and `close` to end the pool on shutdown. The pool connects on the first query, so creating it
 * never fails.
 */
export function createDatabase(url: string): { db: Database; close: () => Promise<void> } {
    const pool = new Pool({
        connectionString: url,
        max: 10,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 10_000,
    });

    // Neon can drop idle connections (e.g. when compute suspends): log it instead of crashing; the pool reconnects.
    pool.on('error', (err) => {
        logger.error({ error: describeError(err) }, 'Postgres pool error');
    });

    return { db: drizzle({ client: pool, schema }), close: () => pool.end() };
}

/**
 * Checks the database answers, for /api/health and the start-up log. Never throws.
 *
 * @param db - The database to check.
 * @returns 'connected', or 'error' with the failure as `describeError` gives it (it can name hosts and roles: log it,
 * never send it).
 */
export async function checkDatabase(db: Database): Promise<{ status: DbStatus; error?: string }> {
    try {
        await db.execute(sql`select 1`);

        return { status: 'connected' };
    } catch (err) {
        return { status: 'error', error: describeError(err) };
    }
}
