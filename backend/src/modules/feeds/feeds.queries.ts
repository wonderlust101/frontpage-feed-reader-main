import { eq, exists, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../../db';
import { subscriptions } from '../subscriptions/subscriptions.schema';
import { feeds, starterFeeds } from './feeds.schema';

/**
 * The condition for a feed somebody sees: one a reader follows, or one of the catalogue, which guests read.
 *
 * @remarks One EXISTS over both tables, not two joined by OR: for those Postgres may read every subscription there is.
 * @param db - The database the condition is for.
 * @returns The condition, for a query on `feeds`.
 */
export function isShown(db: Database): SQL {
    const one = { one: sql`1` };

    return exists(
        db
            .select(one)
            .from(subscriptions)
            .where(eq(subscriptions.feedId, feeds.id))
            .unionAll(db.select(one).from(starterFeeds).where(eq(starterFeeds.feedId, feeds.id))),
    );
}
