import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { join } from 'node:path';
import * as schema from '../../src/db/schema';

const MIGRATIONS_DIR = join(import.meta.dir, '../../drizzle');

/**
 * An in-memory Postgres (PGlite) with every committed migration applied.
 *
 * @returns The database, `queries` (each query's SQL from now on, for tests that count them) and `close`.
 */
export async function createTestDb() {
    const client = new PGlite();
    const queries: string[] = [];
    let recording = false;
    const db = drizzle({ client, schema, logger: { logQuery: (query) => recording && queries.push(query) } });

    await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
    recording = true;

    return { db, queries, close: () => client.close() };
}
