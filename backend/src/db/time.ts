import { sql, type SQL, type SQLWrapper } from 'drizzle-orm';
import type { Database } from './index';

/**
 * Postgres's current time (its transaction's start), so "as of" times come from the database's clock, not the
 * server's.
 *
 * @param db - Database or transaction to ask.
 * @returns The time, rounded down to milliseconds.
 * @throws {Error} When Postgres returns no row (never expected).
 */
export async function databaseNow(db: Database): Promise<Date> {
    // Drizzle's select needs a FROM; a one-row stand-in keeps the result typed (db.execute's isn't, across drivers).
    const [clock] = await db.select({ now: microsecondUtcText(sql`now()`) }).from(sql`(values (1)) as clock`);

    if (!clock)
        throw new Error('Postgres returned no time');

    return new Date(clock.now);
}

/**
 * A timestamp as UTC text with microseconds, because a JS Date would round it to milliseconds.
 *
 * @param timestamp - A timestamptz column or SQL expression.
 * @returns SQL that selects it as text.
 * @example
 * db.select({ at: microsecondUtcText(items.sortAt) }) // at: '2026-03-01T10:00:00.123456Z'
 */
export function microsecondUtcText(timestamp: SQLWrapper): SQL<string> {
    return sql<string>`to_char(${timestamp} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
}
