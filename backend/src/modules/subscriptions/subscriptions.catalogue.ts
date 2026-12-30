// Following catalogue feeds: one from Discover, or many at once from the welcome. The locks, in this order: the reader's
// library lock, the categories and then the feeds by id, and the new subscriptions, added in feed order.

import { and, eq, inArray, sql } from 'drizzle-orm';
import { MAX_SUBSCRIPTIONS, slugify, type CategoryColor, type FollowCatalogueRequest, type FollowCatalogueResponse } from '@frontpage/shared';
import { CATALOGUE } from '@frontpage/shared/catalogue';
import type { Database, Transaction } from '../../db';
import { NotFoundError } from '../../errors';
import { retryOnClash } from '../../lib/error-code';
import { pickFreeSlug } from '../../lib/slug';
import { takeLibraryLock } from '../categories/categories.queries';
import { CATEGORY_UNIQUE_INDEXES, ensureCategories } from '../categories/categories.service';
import { feeds, starterFeeds } from '../feeds/feeds.schema';
import { takenSubscriptionSlugs } from './subscriptions.queries';
import { findSubscriptions, markNewestUnread, NEW_FEED_UNREAD, SLUG_UNIQUE_INDEX, subscriptionLimitError } from './subscriptions.service';
import { subscriptions } from './subscriptions.schema';

interface FollowedIds {
    subscriptionIds: string[];
    newCategoryIds: string[];
    newSubscriptionIds: string[];
}

// Each feed's newest unread when several are asked for at once, so a first front page isn't hundreds of articles.
const SEVERAL_FEEDS_UNREAD = 3;

const FEED_UNIQUE_KEY = 'subscriptions_user_id_feed_id_unique';

/**
 * Follows catalogue feeds, all or none, each in the reader's category named after its topic (made if they have none) and
 * under the catalogue's title: a feed that calls itself something else gets it as the reader's custom title. Safe to
 * repeat: a feed they follow already is answered as it is.
 *
 * @remarks One reader's follows take turns (the library lock), so a double press finds what the first one added. A
 * subscribe, or a category made or renamed meanwhile, doesn't take the lock: a clash with one runs the follow again.
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param request - The feeds' ids; one listed twice counts once.
 * @param now - The time to judge each feed's health at.
 * @returns The subscriptions, new and old, in the order asked, and the ids of the categories and subscriptions made now.
 * @throws {NotFoundError} `feed_not_found` (404), following none, unless every feed is in the catalogue: the same answer
 * for a feed somebody else added as for one that doesn't exist.
 * @throws {ConflictError} `subscription_limit_reached` or `category_limit_reached` (409), following none.
 */
export async function followCatalogueFeeds(db: Database, userId: string, request: FollowCatalogueRequest, now = new Date()): Promise<FollowCatalogueResponse> {
    const feedIds = [...new Set(request.feedIds)];
    const { subscriptionIds, newCategoryIds, newSubscriptionIds } = await retryOnClash(
        () => db.transaction((tx) => followMissing(tx, userId, feedIds)),
        FEED_UNIQUE_KEY,
        SLUG_UNIQUE_INDEX,
        ...CATEGORY_UNIQUE_INDEXES,
    );
    const byFeed = new Map((await findSubscriptions(db, userId, subscriptionIds, now)).map((subscription) => [subscription.feedId, subscription]));

    return { subscriptions: feedIds.flatMap((feedId) => byFeed.get(feedId) ?? []), newCategoryIds, newSubscriptionIds };
}

/**
 * Follows the feeds the reader doesn't follow yet.
 *
 * @param tx - Transaction to run in.
 * @param userId - The signed-in reader.
 * @param feedIds - The feeds asked for, each once.
 * @returns The ids of the reader's subscriptions to all of them, and of the categories and subscriptions made just now.
 * @throws {NotFoundError} `feed_not_found` (404) unless every feed is in the catalogue.
 * @throws {ConflictError} `subscription_limit_reached` or `category_limit_reached` (409).
 */
async function followMissing(tx: Transaction, userId: string, feedIds: string[]): Promise<FollowedIds> {
    // Before any read, so what the reader's other follows added is seen.
    await takeLibraryLock(tx, userId);

    const entryOf = await findCatalogueEntries(tx, feedIds);
    const followed = await tx
        .select({ id: subscriptions.id, feedId: subscriptions.feedId })
        .from(subscriptions)
        .where(and(eq(subscriptions.userId, userId), inArray(subscriptions.feedId, feedIds)));
    const followedFeedIds = new Set(followed.map((subscription) => subscription.feedId));
    const missing = feedIds.filter((feedId) => !followedFeedIds.has(feedId));

    if (missing.length === 0)
        return { subscriptionIds: followed.map((subscription) => subscription.id), newCategoryIds: [], newSubscriptionIds: [] };

    const topics = [...new Set(missing.flatMap((feedId) => entryOf.get(feedId)?.topic ?? []))];
    // Every preset is a category color: packages/shared/test/catalogue.test.ts checks it.
    const ensured = await ensureCategories(tx, userId, topics.map(({ name, preset }) => ({ name, color: preset as CategoryColor })));
    const categoryIds = new Map(topics.map((topic, index) => [topic, ensured[index]?.id]));

    // Held: a feed merge deleting one before the insert would fail its foreign key (a 500).
    const liveFeeds = await tx
        .select({ id: feeds.id, title: feeds.title, lastSuccessAt: feeds.lastSuccessAt })
        .from(feeds).where(inArray(feeds.id, missing)).orderBy(feeds.id).for('key share');

    if (liveFeeds.length !== missing.length)
        throw feedNotFoundError();

    const taken = await takenSubscriptionSlugs(tx, userId);
    const rows = liveFeeds.map((feed) => {
        const { topic, title } = entryOf.get(feed.id)!;
        const slug = pickFreeSlug(slugify(title, 'feed'), taken);

        taken.add(slug);

        // A feed never fetched has the seed's title, not its own yet.
        const isOwnTitle = title === feed.title && feed.lastSuccessAt !== null;

        return { userId, feedId: feed.id, customTitle: isOwnTitle ? null : title, categoryId: categoryIds.get(topic), slug, readCutoff: sql`now()` };
    });
    const added = await tx.insert(subscriptions).values(rows).returning({ id: subscriptions.id });

    // Counted after the insert, so throwing here adds none of them, nor their categories.
    if (await tx.$count(subscriptions, eq(subscriptions.userId, userId)) > MAX_SUBSCRIPTIONS)
        throw subscriptionLimitError();

    await markNewestUnread(tx, userId, missing, feedIds.length === 1 ? NEW_FEED_UNREAD : SEVERAL_FEEDS_UNREAD);

    return {
        subscriptionIds: [...followed, ...added].map((subscription) => subscription.id),
        newCategoryIds: ensured.filter((category) => category.isNew).map((category) => category.id),
        newSubscriptionIds: added.map((subscription) => subscription.id),
    };
}

/**
 * The catalogue category and title of each feed.
 *
 * @param tx - Transaction to read in.
 * @param feedIds - The feeds' ids, each once.
 * @returns The category and title by feed id.
 * @throws {NotFoundError} `feed_not_found` (404) unless every feed is in the catalogue.
 */
async function findCatalogueEntries(tx: Transaction, feedIds: string[]) {
    const starters = await tx
        .select({ feedId: starterFeeds.feedId, categoryId: starterFeeds.categoryId, title: starterFeeds.title })
        .from(starterFeeds)
        .where(inArray(starterFeeds.feedId, feedIds));
    // A starter row left in a category the catalogue dropped is not in the catalogue, as the guest lists have it.
    const entries = starters.flatMap(({ feedId, categoryId, title }) => {
        const topic = CATALOGUE.find((category) => category.id === categoryId);

        return topic ? [[feedId, { topic, title }] as const] : [];
    });

    if (entries.length !== feedIds.length)
        throw feedNotFoundError();

    return new Map(entries);
}

/**
 * The error for a feed the catalogue doesn't have.
 *
 * @returns `feed_not_found` (404).
 */
function feedNotFoundError(): NotFoundError {
    return new NotFoundError('feed_not_found', 'Feed not found');
}
