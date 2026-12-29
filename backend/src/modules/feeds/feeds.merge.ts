import { and, eq, exists, inArray, notExists, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { FeedRedirect } from '@frontpage/shared';
import type { Transaction } from '../../db';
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
 * Whether two URLs are on the same site: the same hostname, ignoring a leading `www.`.
 *
 * @param fromUrl - The URL the feed is stored under.
 * @param toUrl - Where it permanently redirected.
 * @returns True for http → https or `www.` added or removed; false for any other host.
 */
function isSameSite(fromUrl: string, toUrl: string): boolean {
    const siteOf = (url: string) => new URL(url).hostname.replace(/^www\./, '');

    return siteOf(fromUrl) === siteOf(toUrl);
}

/**
 * Merges one stored feed into another: its items, subscriptions, bookmarks, read states and starter-catalog entry
 * move over, then the old row is deleted.
 *
 * @remarks Where both feeds hold the same thing (an item guid, a subscription, a bookmark or a read state), `intoId`'s
 * copy wins.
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

    // Each item of the old feed whose guid the kept feed also has, paired with the kept feed's copy.
    const duplicateItem = alias(items, 'duplicate_item');
    const keptItem = alias(items, 'kept_item');
    const duplicates = tx
        .select({ fromItemId: sql<string>`${duplicateItem.id}`.as('from_item_id'), intoItemId: sql<string>`${keptItem.id}`.as('into_item_id') })
        .from(duplicateItem)
        .innerJoin(keptItem, and(eq(keptItem.feedId, intoId), eq(keptItem.guid, duplicateItem.guid)))
        .where(eq(duplicateItem.feedId, fromId))
        .as('duplicates');
    const duplicateItemIds = tx.select({ id: duplicates.fromItemId }).from(duplicates);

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
                .innerJoin(duplicates, eq(duplicates.fromItemId, itemReadStates.itemId)),
        )
        .onConflictDoNothing();

    // Bookmarks block deleting their item (RESTRICT), so the duplicates' bookmarks go first; read states cascade.
    await tx.delete(bookmarks).where(inArray(bookmarks.itemId, duplicateItemIds));
    await tx.delete(items).where(inArray(items.id, duplicateItemIds));
    await tx.update(items).set({ feedId: intoId }).where(eq(items.feedId, fromId));

    const keptSubscription = alias(subscriptions, 'kept_subscription');
    const alsoFollowsKeptFeed = tx
        .select({ id: keptSubscription.id })
        .from(keptSubscription)
        .where(and(eq(keptSubscription.feedId, intoId), eq(keptSubscription.userId, subscriptions.userId)));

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
