// The database's clock, and timestamps as microsecond text (a JS Date would round them to milliseconds).

import { sql, type SQL, type SQLWrapper } from 'drizzle-orm';
import type { Database } from './index';

// Postgres's clock, the one that stamps first_seen_at, so a cutoff never compares two clocks. Rounded down to milliseconds.
export async function databaseNow(db: Database): Promise<Date> {
    // Drizzle's select needs a FROM; a one-row stand-in keeps the result typed (db.execute's isn't, across drivers).
    const [clock] = await db.select({ now: microsecondUtcText(sql`now()`) }).from(sql`(values (1)) as clock`);

    if (!clock)
        throw new Error('Postgres returned no time');

    return new Date(clock.now);
}

// e.g. "2026-03-01T10:00:00.123456Z". Times go out as this text because a JS Date would round them to milliseconds.
export function microsecondUtcText(timestamp: SQLWrapper): SQL<string> {
    return sql<string>`to_char(${timestamp} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
}
