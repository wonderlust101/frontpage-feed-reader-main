import { and, eq, not, notExists, sql, type SQL } from 'drizzle-orm';
import { UNUSED_FEED_DAYS } from '@frontpage/shared';
import type { Database } from '../../db';
import { logger } from '../../config/logger';
import { describeError } from '../../lib/error-code';
import { bookmarks } from '../bookmarks/bookmarks.schema';
import { items } from '../items/items.schema';
import { isShown } from './feeds.queries';
import { feeds } from './feeds.schema';

/**
 * Deletes, for good, the feeds nobody has had for UNUSED_FEED_DAYS, with their articles: not followed, not in the
 * catalogue, and no article of theirs bookmarked.
 *
 * @remarks Each by itself, so one that can't be deleted is logged and keeps none of the others.
 * @param db - Database to delete from.
 * @param isStopping - Asked before each feed; the rest wait for the next time.
 */
export async function deleteUnusedFeeds(db: Database, isStopping: () => boolean = () => false): Promise<void> {
    const unused = await db.select({ id: feeds.id, url: feeds.url }).from(feeds).where(isUnused(db));

    for (const { id, url } of unused) {
        if (isStopping())
            return;

        try {
            if (await deleteIfUnused(db, id))
                logger.info({ feedId: id, host: new URL(url).hostname }, 'Unused feed deleted');
        } catch (err) {
            logger.error({ feedId: id, error: describeError(err) }, 'Unused feed not deleted');
        }
    }
}

/**
 * Deletes one feed, if it is unused still. Its articles go with it, and their read marks (foreign keys).
 *
 * @param db - Database to delete from.
 * @param feedId - The feed.
 * @returns Whether it was deleted: false when somebody has it by now.
 * @throws {Error} A foreign key error when somebody bookmarked one of its articles at this very moment; nothing is deleted.
 */
export async function deleteIfUnused(db: Database, feedId: string): Promise<boolean> {
    return db.transaction(async (tx) => {
        // Nobody can follow it or put it in the catalogue from here, so what the next statement sees stays true.
        await tx.select({ id: feeds.id }).from(feeds).where(eq(feeds.id, feedId)).for('update');

        const deleted = await tx.delete(feeds).where(and(eq(feeds.id, feedId), isUnused(tx))).returning({ id: feeds.id });

        return deleted.length > 0;
    });
}

/**
 * The condition for a feed that nobody has had for UNUSED_FEED_DAYS.
 *
 * @remarks Every check of a feed sets its `updated_at`, and a feed nobody has isn't checked: that is about when its last
 * reader left. Removing a bookmark, once readers can, has to set it too, or the feed would go at once.
 * @param db - The database the condition is for.
 * @returns The condition, for a query on `feeds`.
 */
function isUnused(db: Database): SQL | undefined {
    const aBookmark = db
        .select({ one: sql`1` })
        .from(items)
        .innerJoin(bookmarks, eq(bookmarks.itemId, items.id))
        .where(eq(items.feedId, feeds.id));

    return and(sql`${feeds.updatedAt} < now() - ${UNUSED_FEED_DAYS} * interval '1 day'`, not(isShown(db)), notExists(aBookmark));
}
