import { and, eq, exists, inArray, isNull, notExists, or, sql, type SQLWrapper } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { FeedRedirect } from '@frontpage/shared';
import type { Transaction } from '../../db';
import { users } from '../auth/auth.schema';
import { bookmarks } from '../bookmarks/bookmarks.schema';
import { itemReadStates, items } from '../items/items.schema';
import { subscriptions } from '../subscriptions/subscriptions.schema';
import { feeds, starterFeeds } from './feeds.schema';

export interface StorageTarget {
    url: string;
    movedFrom: string | null;
    mergedFeedId: string | null;
}

/**
 * Where to store a fetch's result. A permanent redirect (301/308 on every hop) on the same site moves a stored feed to
 * its new URL, merging it into the feed already stored there; a temporary one, or one to another site, changes nothing.
 *
 * @param tx - Transaction to run in.
 * @param storedFeedId - The stored feed's id, or null when it's new.
 * @param feedUrl - The URL it was fetched from.
 * @param redirect - The redirect the fetch followed, if any.
 * @returns The URL to store under, the URL it moved from, and the feed merged away (null when none).
 */
export async function applyPermanentRedirect(
    tx: Transaction,
    storedFeedId: string | null,
    feedUrl: string,
    redirect: FeedRedirect | null,
): Promise<StorageTarget> {
    // One that ends where it started (a loop through a cookie or a slash) is no move: merging would delete the feed.
    if (!redirect?.permanent || redirect.to === feedUrl)
        return { url: feedUrl, movedFrom: null, mergedFeedId: null };

    // A new feed is simply stored under the new URL; upsertFeed reuses the row if one is already there.
    if (!storedFeedId)
        return { url: redirect.to, movedFrom: null, mergedFeedId: null };

    // The feed's server picks where it redirects: a move onto another site's feed would plant its articles there.
    if (!isSameSite(feedUrl, redirect.to))
        return { url: feedUrl, movedFrom: null, mergedFeedId: null };

    const [existing] = await tx.select({ id: feeds.id }).from(feeds).where(eq(feeds.url, redirect.to));

    if (existing) {
        await mergeFeeds(tx, storedFeedId, existing.id);

        return { url: redirect.to, movedFrom: feedUrl, mergedFeedId: storedFeedId };
    }

    await tx.update(feeds).set({ url: redirect.to }).where(eq(feeds.id, storedFeedId));

    return { url: redirect.to, movedFrom: feedUrl, mergedFeedId: null };
}

/**
 * Whether two URLs are on the same site: the same host and port, ignoring a leading `www.`, and on a host with a folder
 * per person (`/~ada/`) the same person's.
 *
 * @param fromUrl - The URL the feed is stored under.
 * @param toUrl - Where it permanently redirected.
 * @returns True for http → https or `www.` added or removed; false for any other host.
 */
function isSameSite(fromUrl: string, toUrl: string): boolean {
    const siteOf = (url: string) => {
        // `host` has the port only when it isn't the scheme's own, so http → https still matches.
        const { host, pathname } = new URL(url);

        return `${host.replace(/^www\./, '')}${pathname.match(/^\/~[^/]+/)?.[0] ?? ''}`;
    };

    return siteOf(fromUrl) === siteOf(toUrl);
}

/**
 * Merges one stored feed into another: its items, subscriptions, bookmarks, read states and starter-catalog entry
 * move over, then the old row is deleted.
 *
 * @remarks Where both feeds hold the same thing (an item guid, a subscription, a bookmark or a read state), `intoId`'s
 * copy wins. No article a reader has read turns unread, and one turns read only for somebody who follows both and opened
 * the other copy.
 * @param tx - Transaction to run in.
 * @param fromId - The feed merged away.
 * @param intoId - The feed kept.
 */
async function mergeFeeds(tx: Transaction, fromId: string, intoId: string) {
    // Lock both rows in a fixed order so two merges of the same pair can't deadlock.
    await tx
        .select({ id: feeds.id })
        .from(feeds)
        .where(inArray(feeds.id, [fromId, intoId]))
        .orderBy(feeds.id)
        .for('update');

    const bothFeeds = inArray(subscriptions.feedId, [fromId, intoId]);

    // Then the followers' accounts: the marks written below need them, and deleting an account locks it before its
    // subscriptions.
    await tx
        .select({ id: users.id })
        .from(users)
        .where(inArray(users.id, tx.select({ id: subscriptions.userId }).from(subscriptions).where(bothFeeds)))
        .orderBy(users.id)
        .for('key share');
    // Then the subscriptions, before any article: marking one read locks the same two in this order.
    await tx
        .select({ id: subscriptions.id })
        .from(subscriptions)
        .where(bothFeeds)
        .orderBy(subscriptions.feedId, subscriptions.id)
        .for('update');

    // Each item of the old feed whose guid the kept feed also has, paired with the kept feed's copy.
    const duplicateItem = alias(items, 'duplicate_item');
    const keptItem = alias(items, 'kept_item');
    const duplicates = tx
        .select({
            fromItemId: sql<string>`${duplicateItem.id}`.as('from_item_id'),
            intoItemId: sql<string>`${keptItem.id}`.as('into_item_id'),
            fromSeenAt: sql<Date>`${duplicateItem.firstSeenAt}`.as('from_seen_at'),
            intoSeenAt: sql<Date>`${keptItem.firstSeenAt}`.as('into_seen_at'),
        })
        .from(duplicateItem)
        .innerJoin(keptItem, and(eq(keptItem.feedId, intoId), eq(keptItem.guid, duplicateItem.guid)))
        .where(eq(duplicateItem.feedId, fromId))
        .as('duplicates');
    const duplicateItemIds = tx.select({ id: duplicates.fromItemId }).from(duplicates);
    const keptSubscription = alias(subscriptions, 'kept_subscription');

    await tx
        .insert(bookmarks)
        .select(
            tx
                .select({ userId: bookmarks.userId, itemId: duplicates.intoItemId, createdAt: bookmarks.createdAt })
                .from(bookmarks)
                .innerJoin(duplicates, eq(duplicates.fromItemId, bookmarks.itemId)),
        )
        .onConflictDoNothing();
    await tx
        .insert(itemReadStates)
        .select(
            tx
                .select({ userId: itemReadStates.userId, itemId: duplicates.intoItemId, isRead: itemReadStates.isRead })
                .from(itemReadStates)
                .innerJoin(duplicates, eq(duplicates.fromItemId, itemReadStates.itemId))
                .leftJoin(keptSubscription, and(eq(keptSubscription.feedId, intoId), eq(keptSubscription.userId, itemReadStates.userId)))
                // Whoever follows both may have read the kept copy without a mark, by its cutoff.
                .where(or(itemReadStates.isRead, isNull(keptSubscription.id))),
        )
        .onConflictDoNothing();

    const alsoFollowsKeptFeed = tx
        .select({ id: keptSubscription.id })
        .from(keptSubscription)
        .where(and(eq(keptSubscription.feedId, intoId), eq(keptSubscription.userId, subscriptions.userId)));

    // An unmarked article is read when it was first seen before the reader's cutoff, and the kept copy was seen at another
    // time. Whoever moves over gets a mark where that would change the answer.
    const wasRead = isBefore(duplicates.fromSeenAt, subscriptions.readCutoff);
    const wouldBeRead = isBefore(duplicates.intoSeenAt, subscriptions.readCutoff);

    await tx
        .insert(itemReadStates)
        .select(
            tx
                .select({ userId: subscriptions.userId, itemId: duplicates.intoItemId, isRead: wasRead.as('was_read') })
                .from(subscriptions)
                .innerJoin(duplicates, sql`true`)
                .where(and(eq(subscriptions.feedId, fromId), notExists(alsoFollowsKeptFeed), sql`${wasRead} <> ${wouldBeRead}`)),
        )
        .onConflictDoNothing();

    // Bookmarks block deleting their item (RESTRICT), so the duplicates' bookmarks go first; read states cascade.
    await tx.delete(bookmarks).where(inArray(bookmarks.itemId, duplicateItemIds));
    await tx.delete(items).where(inArray(items.id, duplicateItemIds));

    // The rest were only in the old feed. Whoever follows both sees them by the kept subscription's cutoff from now on.
    const wasReadThere = isBefore(items.firstSeenAt, subscriptions.readCutoff);
    const wouldBeReadHere = isBefore(items.firstSeenAt, keptSubscription.readCutoff);

    await tx
        .insert(itemReadStates)
        .select(
            tx
                .select({ userId: subscriptions.userId, itemId: items.id, isRead: wasReadThere.as('was_read') })
                .from(subscriptions)
                .innerJoin(keptSubscription, and(eq(keptSubscription.feedId, intoId), eq(keptSubscription.userId, subscriptions.userId)))
                .innerJoin(items, eq(items.feedId, fromId))
                .where(and(eq(subscriptions.feedId, fromId), sql`${wasReadThere} <> ${wouldBeReadHere}`)),
        )
        .onConflictDoNothing();
    await tx.update(items).set({ feedId: intoId }).where(eq(items.feedId, fromId));

    await tx.delete(subscriptions).where(and(eq(subscriptions.feedId, fromId), exists(alsoFollowsKeptFeed)));
    await tx.update(subscriptions).set({ feedId: intoId }).where(eq(subscriptions.feedId, fromId));

    const keptStarter = alias(starterFeeds, 'kept_starter');
    const keptFeedIsStarter = tx.select({ feedId: keptStarter.feedId }).from(keptStarter).where(eq(keptStarter.feedId, intoId));

    await tx
        .update(starterFeeds)
        .set({ feedId: intoId })
        .where(and(eq(starterFeeds.feedId, fromId), notExists(keptFeedIsStarter)));
    await tx.delete(feeds).where(eq(feeds.id, fromId));
}

/**
 * Whether an article without a mark is read: first seen before the reader's cutoff.
 *
 * @param firstSeenAt - When the article was first seen.
 * @param cutoff - The subscription's read cutoff; null when they never marked all as read.
 * @returns The SQL condition, never null.
 */
function isBefore(firstSeenAt: SQLWrapper, cutoff: SQLWrapper) {
    return sql<boolean>`(${cutoff} is not null and ${firstSeenAt} < ${cutoff})`;
}
