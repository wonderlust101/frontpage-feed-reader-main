import { and, asc, eq, gt } from 'drizzle-orm';
import type { Database } from '../../db';
import { hasNothingToRead } from '../../lib/feed/nothing-to-read';
import { items } from './items.schema';

const BATCH_SIZE = 500;

/**
 * Sets `is_link_only` on every stored item from its body, once after migration 0015: items still in their feed get it
 * on their next refresh, older ones only from here. Safe to run again: it writes only the rows whose flag differs.
 *
 * @remarks Walks the table by id in batches, so no long transaction holds the rows the scheduler writes. Each write
 * needs the row's content hash unchanged since it was read: a feed refresh in between already set the flag for the new
 * body, and would never rewrite it again.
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
            .select({ id: items.id, contentHtml: items.contentHtml, contentHash: items.contentHash, isLinkOnly: items.isLinkOnly })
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

        // One by one, each against its own hash. On the first run after 0015 every link-only item differs (thousands on a
        // big database, a few minutes at one round trip each): fine for a one-time script.
        for (const row of wrong) {
            if (!(await setLinkOnlyIfUnchanged(db, row, !row.isLinkOnly)))
                changed--;
        }
    }
}

/**
 * Sets one item's flag, unless a feed refresh rewrote the item since it was read: that refresh set the flag for the new
 * body, and would never rewrite it again.
 *
 * @param db - The database.
 * @param row - The item's id and the content hash it was read with.
 * @param isLinkOnly - The flag to set.
 * @returns Whether the row was written.
 */
export async function setLinkOnlyIfUnchanged(db: Database, row: { id: string; contentHash: string }, isLinkOnly: boolean): Promise<boolean> {
    const written = await db
        .update(items)
        .set({ isLinkOnly })
        .where(and(eq(items.id, row.id), eq(items.contentHash, row.contentHash)))
        .returning({ id: items.id });

    return written.length > 0;
}
