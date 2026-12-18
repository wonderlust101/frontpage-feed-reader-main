// Makes starter_feeds match the guest catalogue (packages/shared/data/frontpage-sample-feeds.json) on whatever DATABASE_URL points at.
// Prints the database host first, then the plan; writes it only with --apply.
// Usage: bun run seed:guest [--apply]  (the root script forwards the flag, `bun run --cwd backend seed:guest --apply` also works)

import { CATALOGUE } from '@frontpage/shared/catalogue';
import { createDatabase } from '../db';
import { env } from '../config/env';
import { applyCatalogueSync, planCatalogueSync, type CatalogueSyncPlan } from '../modules/guest/guest.catalogue';
import { feeds, starterFeeds } from '../modules/feeds/feeds.schema';

if (!env.DATABASE_URL) {
    console.error('DATABASE_URL is not set.');
    process.exit(1);
}

console.log(`Database host: ${new URL(env.DATABASE_URL).hostname}`);

const apply = process.argv.includes('--apply');
const { db, close } = createDatabase(env.DATABASE_URL);

/**
 * Prints the plan: counts, then one line per change.
 *
 * @param plan - What the sync adds, changes or removes.
 */
function print(plan: CatalogueSyncPlan): void {
    if (!plan.newFeeds.length && !plan.upserts.length && !plan.removals.length) {
        console.log('Nothing to change.');

        return;
    }

    console.log(`${plan.newFeeds.length} new feeds, ${plan.upserts.length} starter rows to write, ${plan.removals.length} to remove.`);

    for (const f of plan.newFeeds)
        console.log(`  new feed: ${f.title} <${f.url}>`);

    for (const u of plan.upserts)
        console.log(`  starter: ${u.categoryId} #${u.position} ${u.title}`);

    for (const r of plan.removals)
        console.log(`  remove starter: ${r.title}`);
}

try {
    // The plan is printed before anything is written, so the host and the changes are on screen first.
    print(planCatalogueSync(CATALOGUE, await db.select({ id: feeds.id, url: feeds.url }).from(feeds), await db.select().from(starterFeeds)));

    if (apply) {
        await applyCatalogueSync(db, CATALOGUE);
        console.log('Applied.');
    } else {
        console.log('Dry run: nothing written. Run again with --apply.');
    }
} finally {
    await close();
}
