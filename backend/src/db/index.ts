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

interface DatabaseOptions {
    /** How long a query may take before it fails; without one, as long as it needs (the scripts). */
    queryTimeoutMs?: number;
}

/**
 * Creates the server's database: one node-postgres connection pool for the server's lifetime, on Neon's pooled URL.
 * `server.ts` calls it once and hands the database to everything that needs it.
 *
 * @remarks A connection that is lost or stops answering fails what was using it, is logged, and is replaced.
 * @param url - The pooled `DATABASE_URL`.
 * @param options - The time limit on each query.
 * @returns The database, and `close` to end the pool on shutdown. The pool connects on the first query, so creating it
 * never fails.
 */
export function createDatabase(url: string, { queryTimeoutMs }: DatabaseOptions = {}): { db: Database; close: () => Promise<void> } {
    const pool = new Pool({
        connectionString: url,
        max: 10,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 10_000,
        // A connection can die without being closed: both notice, where a query would otherwise wait for good.
        keepAlive: true,
        query_timeout: queryTimeoutMs,
    });

    // Neon can drop idle connections (e.g. when compute suspends): log it instead of crashing; the pool reconnects.
    pool.on('error', (err) => {
        logger.error({ error: describeError(err) }, 'Postgres pool error');
    });

    // The pool listens only to idle connections: without this, one lost in the middle of a transaction ends the server.
    pool.on('connect', (client) => {
        client.on('error', (err) => {
            logger.error({ error: describeError(err) }, 'Postgres connection error');
        });
    });

    const db = drizzle({ client: pool, schema });

    // Drizzle 0.45 begins a transaction before the block that gives its connection back, so one lost at BEGIN is never
    // returned, and ten of them stop every query. Given one connection instead of the pool, it leaves that to us.
    // shortcut: remove this once Drizzle is at 1.0, which does it right.
    db.transaction = async (run, config) => {
        const client = await pool.connect();
        let isStuck = false;

        try {
            return await drizzle({ client, schema }).transaction(run, config);
        } catch (err) {
            isStuck = isQueryTimeout(err);

            throw err;
        } finally {
            // One still waiting for its answer is closed, or the next query on it would wait too.
            client.release(isStuck);
        }
    };

    return { db, close: () => pool.end() };
}

/**
 * Whether a query was given up on after its time limit.
 *
 * @param err - What the query threw; Drizzle wraps the driver's error.
 * @returns True for `pg`'s timeout, which has no code, only this message.
 */
function isQueryTimeout(err: unknown): boolean {
    return [err, err instanceof Error ? err.cause : undefined].some((level) => level instanceof Error && level.message === 'Query read timeout');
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
