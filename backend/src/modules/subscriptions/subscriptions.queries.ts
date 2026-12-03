// What other modules may ask about a reader's subscriptions: whether they follow a feed. It imports no service, so items
// can use it without loading the subscribe and ingest chain.

import { and, eq } from 'drizzle-orm';
import type { Database } from '../../db';
import { NotFoundError } from '../../errors';
import { subscriptions } from './subscriptions.schema';

// Throws `feed_not_found` (404) unless the reader follows the feed, the same answer as for one that doesn't exist.
export async function assertFollowsFeed(db: Database, userId: string, feedId: string): Promise<void> {
    const subscriptionId = await findSubscriptionId(db, userId, feedId);

    if (!subscriptionId)
        throw new NotFoundError('feed_not_found', 'Feed not found');
}

export async function findSubscriptionId(db: Database, userId: string, feedId: string): Promise<string | undefined> {
    const [row] = await db
        .select({ id: subscriptions.id })
        .from(subscriptions)
        .where(and(eq(subscriptions.userId, userId), eq(subscriptions.feedId, feedId)));

    return row?.id;
}
