// Sets items.is_link_only from each stored body, once after migration 0015, on whatever DATABASE_URL points at.
// Prints the database host first, then the count; writes only with --apply. Safe to run again.
// Usage: bun run --cwd backend backfill:link-only [--apply]

import { createDatabase } from '../db';
import { env } from '../config/env';
import { backfillLinkOnly } from '../modules/items/items.backfill';

if (!env.DATABASE_URL) {
    console.error('DATABASE_URL is not set.');
    process.exit(1);
}

console.log(`Database host: ${new URL(env.DATABASE_URL).hostname}`);

const apply = process.argv.includes('--apply');
const { db, close } = createDatabase(env.DATABASE_URL);

try {
    const { checked, changed } = await backfillLinkOnly(db, { apply });

    console.log(`${checked} items checked, ${changed} ${apply ? 'changed' : 'to change'}.`);

    if (!apply)
        console.log('Dry run: nothing written. Run again with --apply.');
} finally {
    await close();
}
