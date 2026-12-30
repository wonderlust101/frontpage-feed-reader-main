import { and, eq, ne } from 'drizzle-orm';
import type { Database, Transaction } from '../../db';
import { ConflictError, NotFoundError } from '../../errors';
import { subscriptions } from './subscriptions.schema';

/**
 * Checks the reader follows a feed.
 *
 * @param db - Database to read.
 * @param userId - The signed-in reader.
 * @param feedId - The feed's id.
 * @throws {NotFoundError} `feed_not_found` (404) unless they follow it: the same answer as for a feed that doesn't
 * exist.
 */
export async function assertFollowsFeed(db: Database, userId: string, feedId: string): Promise<void> {
    const subscriptionId = await findSubscriptionId(db, userId, feedId);

    if (!subscriptionId)
        throw new NotFoundError('feed_not_found', 'Feed not found');
}

/**
 * The slugs the reader's subscriptions hold (all of them: at most MAX_SUBSCRIPTIONS).
 *
 * @param db - Database or transaction to read.
 * @param userId - The signed-in reader.
 * @param exceptId - A subscription whose own slug stays free to it (the one being renamed).
 * @returns The taken slugs.
 */
export async function takenSubscriptionSlugs(db: Database | Transaction, userId: string, exceptId?: string): Promise<Set<string>> {
    const rows = await db
        .select({ slug: subscriptions.slug })
        .from(subscriptions)
        .where(and(eq(subscriptions.userId, userId), exceptId ? ne(subscriptions.id, exceptId) : undefined));

    return new Set(rows.map((row) => row.slug));
}

/**
 * The error for a subscription that isn't the reader's.
 *
 * @returns `subscription_not_found` (404).
 */
export function subscriptionNotFoundError(): NotFoundError {
    return new NotFoundError('subscription_not_found', 'Subscription not found');
}

/**
 * The reader's subscription to a feed.
 *
 * @param db - Database to read.
 * @param userId - The signed-in reader.
 * @param feedId - The feed's id.
 * @returns Its id, or undefined when they don't follow the feed.
 */
export async function findSubscriptionId(db: Database, userId: string, feedId: string): Promise<string | undefined> {
    const [row] = await db
        .select({ id: subscriptions.id })
        .from(subscriptions)
        .where(and(eq(subscriptions.userId, userId), eq(subscriptions.feedId, feedId)));

    return row?.id;
}

/**
 * The error for a feed the reader already follows.
 *
 * @param subscriptionId - Their existing subscription, when known.
 * @returns `already_subscribed` (409) pointing at it.
 */
export function alreadySubscribedError(subscriptionId: string | undefined): ConflictError {
    return new ConflictError('already_subscribed', 'You already follow this feed', { subscriptionId });
}
