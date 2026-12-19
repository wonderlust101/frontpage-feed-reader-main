import { asc, gt, inArray } from 'drizzle-orm';
import type { Database } from '../../db';
import { hasNothingToRead } from '../../lib/feed/nothing-to-read';
import { items } from './items.schema';

const BATCH_SIZE = 500;

/**
 * Sets `is_link_only` on every stored item from its body, once after migration 0015: items still in their feed get it
 * on their next refresh, older ones only from here. Safe to run again: it writes only the rows whose flag differs.
 *
 * @remarks Walks the table by id in batches, so no long transaction holds the rows the scheduler writes.
 * `discussion_url` isn't filled: it comes from the feed's XML, which isn't stored.
 * @param db - The database.
 * @param options - `apply` false counts the changes without writing them; `batchSize` is the rows read at a time.
 * @returns How many items were checked, and how many had (or would have) their flag changed.
 */
export async function backfillLinkOnly(
    db: Database,
    { apply, batchSize = BATCH_SIZE }: { apply: boolean; batchSize?: number },
): Promise<{ checked: number; changed: number }> {
    let checked = 0;
    let changed = 0;
    let after = '';

    for (;;) {
        const rows = await db
            .select({ id: items.id, contentHtml: items.contentHtml, isLinkOnly: items.isLinkOnly })
            .from(items)
            .where(after ? gt(items.id, after) : undefined)
            .orderBy(asc(items.id))
            .limit(batchSize);

        if (!rows.length)
            return { checked, changed };

        const wrong = rows.filter((row) => hasNothingToRead(row.contentHtml) !== row.isLinkOnly);

        checked += rows.length;
        changed += wrong.length;
        after = rows.at(-1)!.id;

        if (!apply)
            continue;

        for (const isLinkOnly of [true, false]) {
            const ids = wrong.filter((row) => row.isLinkOnly !== isLinkOnly).map((row) => row.id);

            if (ids.length)
                await db.update(items).set({ isLinkOnly }).where(inArray(items.id, ids));
        }
    }
}
