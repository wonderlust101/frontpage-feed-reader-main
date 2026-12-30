import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as schema from '../../src/db/schema';

const MIGRATIONS_DIR = join(import.meta.dir, '../../drizzle');

interface Journal { entries: { tag: string }[] }

// A database with every migration applied, saved once per run: opening a copy takes a sixth of the time of migrating again.
let migrated: Promise<Blob> | undefined;

/**
 * Applies every migration to an empty database and saves it.
 *
 * @returns The database's files.
 */
async function saveMigrated(): Promise<Blob> {
    const client = new PGlite();

    await migrate(drizzle({ client }), { migrationsFolder: MIGRATIONS_DIR });

    const saved = await client.dumpDataDir('none');

    await client.close();

    return saved;
}

/**
 * A copy of the migrations folder that ends at `upTo`, for testing what a later migration does to existing rows.
 *
 * @param upTo - The tag of the last migration to keep.
 * @returns The copy's path.
 * @throws {Error} When no migration has that tag.
 */
function migrationsUpTo(upTo: string): string {
    const journal = JSON.parse(readFileSync(join(MIGRATIONS_DIR, 'meta/_journal.json'), 'utf8')) as Journal;
    const end = journal.entries.findIndex((entry) => entry.tag === upTo);

    if (end === -1)
        throw new Error(`No migration tagged ${upTo}`);

    const dir = mkdtempSync(join(tmpdir(), 'frontpage-migrations-'));
    const entries = journal.entries.slice(0, end + 1);

    mkdirSync(join(dir, 'meta'));
    writeFileSync(join(dir, 'meta/_journal.json'), JSON.stringify({ ...journal, entries }));

    for (const { tag } of entries)
        copyFileSync(join(MIGRATIONS_DIR, `${tag}.sql`), join(dir, `${tag}.sql`));

    return dir;
}

/**
 * An in-memory Postgres (PGlite) with every committed migration applied, or only those up to `upTo`.
 *
 * @param options - `upTo`: the tag of the last migration to apply (e.g. '0015_link_only'); `applyRemaining` runs the rest.
 * @returns The database, `queries` (each query's SQL from now on, for tests that count them; a lock's with its name after
 * it), `applyRemaining` and `close`.
 */
export async function createTestDb({ upTo }: { upTo?: string } = {}) {
    const client = upTo ? new PGlite() : new PGlite({ loadDataDir: await (migrated ??= saveMigrated()) });
    const queries: string[] = [];
    let recording = false;
    const logQuery = (query: string, params: unknown[]) => {
        if (recording)
            queries.push(query.includes('pg_advisory_xact_lock') ? `${query} -- ${String(params[0])}` : query);
    };
    const db = drizzle({ client, schema, logger: { logQuery } });

    if (upTo) {
        const folder = migrationsUpTo(upTo);

        await migrate(db, { migrationsFolder: folder });
        rmSync(folder, { recursive: true });
    }

    recording = true;

    return { db, queries, applyRemaining: () => migrate(db, { migrationsFolder: MIGRATIONS_DIR }), close: () => client.close() };
}
