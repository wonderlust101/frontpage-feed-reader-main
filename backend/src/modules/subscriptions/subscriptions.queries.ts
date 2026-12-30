import { and, eq, ne, sql } from 'drizzle-orm';
import type { Database, Transaction } from '../../db';
import { ConflictError, NotFoundError } from '../../errors';
import { itemReadStates, items } from '../items/items.schema';
import { subscriptions } from './subscriptions.schema';

// A new subscription starts with this many of its newest articles unread, the rest read, so a feed with a long back
// catalogue doesn't bury the reader's unread counts (FRR-31).
export const NEW_FEED_UNREAD = 10;

/** Each feed's newest unread when several are asked for at once, so a first front page isn't hundreds of articles. */
export const SEVERAL_FEEDS_UNREAD = 3;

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

/**
 * Marks the newest `count` articles of each new subscription unread, as exceptions to its read cutoff. One statement,
 * however many feeds.
 *
 * @remarks A cutoff alone can't pick them: a feed's first fetch stores every article with the same `first_seen_at`.
 * @param tx - The subscribe's transaction.
 * @param userId - The signed-in reader.
 * @param feedIds - The feeds just followed.
 * @param count - How many articles of each.
 */
export async function markNewestUnread(tx: Transaction, userId: string, feedIds: string[], count: number): Promise<void> {
    await tx.execute(sql`
        insert into ${itemReadStates} (user_id, item_id, is_read)
        select ${userId}, newest.id, false
        from unnest(${sql.param(feedIds)}::uuid[]) as followed(feed_id)
        cross join lateral (
            select ${items.id} from ${items}
            where ${items.feedId} = followed.feed_id
            order by ${items.sortAt} desc, ${items.id} desc
            limit ${count}
        ) as newest
        on conflict do nothing
    `);
}

/**
 * After a feed's first download: whoever followed it before then (a catalogue feed just seeded) starts as if they had
 * followed it now. Their cutoff was earlier than every article, so all of them would be unread.
 *
 * @remarks Feeds followed together were added in one transaction, so they share a `created_at`. The subscriptions are
 * locked in reader order: a reader's own changes lock only theirs, so the two can't wait for each other.
 * @param tx - The transaction that stored the articles.
 * @param feedId - The feed.
 */
export async function settleFirstDownload(tx: Transaction, feedId: string): Promise<void> {
    await tx.execute(sql`
        with followed as (
            select s.id, s.user_id, case when exists (
                select 1 from ${subscriptions} as other where other.user_id = s.user_id and other.created_at = s.created_at and other.id <> s.id
            ) then ${SEVERAL_FEEDS_UNREAD}::int else ${NEW_FEED_UNREAD}::int end as count
            from ${subscriptions} as s
            where s.feed_id = ${feedId}
            order by s.user_id
            for update of s
        ), moved as (
            update ${subscriptions} set read_cutoff = clock_timestamp() from followed where ${subscriptions.id} = followed.id
        )
        insert into ${itemReadStates} (user_id, item_id, is_read)
        select followed.user_id, newest.id, false
        from followed
        cross join lateral (
            select ${items.id} from ${items}
            where ${items.feedId} = ${feedId}
            order by ${items.sortAt} desc, ${items.id} desc
            limit followed.count
        ) as newest
        on conflict do nothing
    `);
}
