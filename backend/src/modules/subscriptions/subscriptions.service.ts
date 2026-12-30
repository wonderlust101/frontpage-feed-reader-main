import { and, eq, inArray, sql } from 'drizzle-orm';
import { MAX_SUBSCRIPTIONS, slugify, type SubscribeRequest, type SubscribeResponse, type Subscription, type SubscriptionDetail, type UpdateSubscriptionRequest } from '@frontpage/shared';
import type { Database, Transaction } from '../../db';
import { parseFeedUrl } from '../../lib/feed';
import { ConflictError, HttpError, NotFoundError, TooManyRequestsError } from '../../errors';
import { isConstraintViolation, retryOnClash } from '../../lib/error-code';
import { pickFreeSlug } from '../../lib/slug';
import { assertOwnCategory, lockOwnCategory } from '../categories/categories.queries';
import { deriveRowHealth, FEED_HEALTH_COLUMNS } from '../feeds/feeds.health';
import { iconLink } from '../images/images.links';
import { ingestFeed } from '../feeds/feeds.ingest';
import { feeds } from '../feeds/feeds.schema';
import { itemReadStates, items } from '../items/items.schema';
import { findFeed, findUnfollowedFeed } from './subscriptions.discover';
import { alreadySubscribedError, findSubscriptionId, subscriptionNotFoundError, takenSubscriptionSlugs } from './subscriptions.queries';
import { subscriptions } from './subscriptions.schema';

type SubscriptionRow = Awaited<ReturnType<typeof selectSubscriptions>>[number];

const SUBSCRIPTION_COLUMNS = {
    id: subscriptions.id,
    feedId: subscriptions.feedId,
    customTitle: subscriptions.customTitle,
    slug: subscriptions.slug,
    categoryId: subscriptions.categoryId,
    pinPosition: subscriptions.pinPosition,
    layout: subscriptions.layout,
    createdAt: subscriptions.createdAt,
    url: feeds.url,
    feedTitle: feeds.title,
    siteUrl: feeds.siteUrl,
    iconHash: feeds.iconHash,
    lastFetchedAt: feeds.lastFetchedAt,
    lastErrorMessage: feeds.lastErrorMessage,
    lastErrorStatus: feeds.lastErrorStatus,
    lastErrorRetryable: feeds.lastErrorRetryable,
    ...FEED_HEALTH_COLUMNS,
};

// A new subscription starts with this many of its newest articles unread, the rest read, so a feed with a long back
// catalogue doesn't bury the reader's unread counts (FRR-31).
export const NEW_FEED_UNREAD = 10;

export const SLUG_UNIQUE_INDEX = 'subscriptions_user_id_slug_unique';

const CATEGORY_FOREIGN_KEY = 'subscriptions_category_id_categories_id_fk';

const FEED_FOREIGN_KEY = 'subscriptions_feed_id_feeds_id_fk';

const DISPLAY_TITLE_ORDER = sql`lower(coalesce(${subscriptions.customTitle}, ${feeds.title}))`;

/**
 * Every subscription of the reader, in one query.
 *
 * @param db - Database to read.
 * @param userId - The signed-in reader.
 * @param now - The time to judge each feed's health at.
 * @returns The subscriptions with their feeds' health, sorted by the title the reader sees (ignoring case).
 */
export async function listSubscriptions(db: Database, userId: string, now = new Date()): Promise<Subscription[]> {
    const rows = await selectSubscriptions(db).where(eq(subscriptions.userId, userId)).orderBy(DISPLAY_TITLE_ORDER, subscriptions.id);

    return rows.map((row) => toSubscription(row, now));
}

/**
 * Subscribes the reader to a feed. A stored feed whose last fetch succeeded within FEED_MIN_REFETCH_MINUTES is reused;
 * otherwise the feed is fetched and stored first. A web page's own feed link is followed once; a page with none has its
 * site's usual feed addresses tried (FEED_PATHS).
 *
 * @remarks The (reader, feed) unique key turns two racing subscribes into one subscription and a 409. The subscription
 * starts read up to Postgres's `now()`, with its newest NEW_FEED_UNREAD articles marked unread, in one transaction.
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param input - The feed (or site) URL as typed, and an optional category.
 * @param now - The time of the subscribe.
 * @param signal - Aborts the fetch, and the subscribe before it's saved, when the reader cancels.
 * @returns The new subscription, with its feed's description, and the page its feed was found on (null when the URL
 * was the feed's own).
 * @throws {HttpError} The feed's error (e.g. `invalid_url`, `not_a_feed` for a page without a feed link, or whose link
 * leads to another page).
 * @throws {NotFoundError} `category_not_found` (404) for a category that isn't the reader's.
 * @throws {ConflictError} `already_subscribed` (409, with the existing subscription's id) or
 * `subscription_limit_reached` (409).
 */
export async function subscribe(db: Database, userId: string, input: SubscribeRequest, now = new Date(), signal?: AbortSignal): Promise<SubscribeResponse> {
    // The feed can be merged into another one between its fetch and the subscription; the next try finds that one.
    return retryOnClash(() => subscribeOnce(db, userId, input, now, signal), FEED_FOREIGN_KEY);
}

/**
 * One try at {@link subscribe}.
 *
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param input - The URL, and the category to file it in.
 * @param now - The time of the subscribe.
 * @param signal - Aborts the fetches.
 * @returns What {@link subscribe} returns.
 * @throws {HttpError} What {@link subscribe} throws.
 * @throws {Error} A foreign key error when the feed was deleted before the subscription was written.
 */
async function subscribeOnce(db: Database, userId: string, input: SubscribeRequest, now: Date, signal: AbortSignal | undefined): Promise<SubscribeResponse> {
    const url = parseFeedUrl(input.url).href;
    const categoryId = input.categoryId ?? null;

    if (categoryId)
        await assertOwnCategory(db, userId, categoryId);

    const stored = await findUnfollowedFeed(db, userId, url);

    // shortcut: two subscribes at once can both pass this check and reach MAX_SUBSCRIPTIONS + 1; lock the user row if it must be exact.
    if (await db.$count(subscriptions, eq(subscriptions.userId, userId)) >= MAX_SUBSCRIPTIONS)
        throw subscriptionLimitError();

    const { feedId, foundOn } = await findFeed(db, userId, url, stored, { now, signal });

    signal?.throwIfAborted();

    const created = await retryOnClash(() => db.transaction(async (tx) => {
        const [feed] = await tx.select({ title: feeds.title }).from(feeds).where(eq(feeds.id, feedId));
        const slug = pickFreeSlug(slugify(feed?.title ?? '', 'feed'), await takenSubscriptionSlugs(tx, userId));
        const [row] = await tx
            .insert(subscriptions)
            .values({ userId, feedId, categoryId, slug, readCutoff: sql`now()` })
            .onConflictDoNothing({ target: [subscriptions.userId, subscriptions.feedId] })
            .returning({ id: subscriptions.id });

        if (row)
            await markNewestUnread(tx, userId, [feedId], NEW_FEED_UNREAD);

        return row;
    }), SLUG_UNIQUE_INDEX).catch(rethrowCategoryGone);

    if (!created)
        throw alreadySubscribedError(await findSubscriptionId(db, userId, feedId));

    return { subscription: await findSubscription(db, userId, created.id, now), foundOn };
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
 * Fetches a failing feed now. A healthy one is answered as it is, without a fetch.
 *
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param id - The subscription's id.
 * @param now - The time of the retry.
 * @returns The subscription after the fetch; a feed that still fails is answered with its new error, not thrown. When the
 * feed turned out to be another one the reader follows, that one's.
 * @throws {NotFoundError} `subscription_not_found` (404) when the subscription isn't the reader's.
 * @throws {TooManyRequestsError} `rate_limited` (429) when the feed's host is busy.
 */
export async function retrySubscription(db: Database, userId: string, id: string, now = new Date()): Promise<SubscriptionDetail> {
    const subscription = await findSubscription(db, userId, id, now);

    if (!subscription.lastError)
        return subscription;

    let keptId = id;

    try {
        const { feedId, mergedFeedId } = await ingestFeed(db, subscription.url, { now, manual: true });

        // Its address moved to a feed the reader may follow already; then this subscription is gone, and that one is left.
        if (mergedFeedId)
            keptId = (await findSubscriptionId(db, userId, feedId)) ?? id;
    } catch (err) {
        // ingestFeed has already stored the feed's own failure; a busy host (stored nothing) and bugs still reach the reader.
        if (!(err instanceof HttpError) || err instanceof TooManyRequestsError)
            throw err;
    }

    return findSubscription(db, userId, keptId, now);
}

/**
 * Renames or moves one of the reader's subscriptions; fields missing from `changes` stay as they are.
 *
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param id - The subscription's id.
 * @param changes - A custom title ("" or null clears it), a category (null = Uncategorized) and/or a layout (null = the category's).
 * @param now - The time to judge the feed's health at.
 * @returns The updated subscription.
 * @throws {NotFoundError} `category_not_found` or `subscription_not_found` (404) for anything that isn't the reader's.
 */
export async function updateSubscription(
    db: Database,
    userId: string,
    id: string,
    changes: UpdateSubscriptionRequest,
    now = new Date(),
): Promise<SubscriptionDetail> {
    const { categoryId } = changes;

    const updated = await retryOnClash(
        () =>
            categoryId
                ? db.transaction(async (tx) => {
                        // The category before the feed, as deleting it locks them: the other way round, each would wait for the other.
                        await lockOwnCategory(tx, userId, categoryId);

                        return applyChanges(tx, userId, id, changes);
                    })
                : applyChanges(db, userId, id, changes),
        SLUG_UNIQUE_INDEX,
    );

    if (!updated)
        throw subscriptionNotFoundError();

    return findSubscription(db, userId, updated.id, now);
}

/**
 * Writes the changes of {@link updateSubscription} to the reader's subscription.
 *
 * @param db - Database, or the transaction that holds the category.
 * @param userId - The signed-in reader.
 * @param id - The subscription's id.
 * @param changes - The changes.
 * @returns The subscription's id, or undefined when it isn't the reader's.
 */
async function applyChanges(db: Database | Transaction, userId: string, id: string, changes: UpdateSubscriptionRequest): Promise<{ id: string } | undefined> {
    // The slug follows the title the reader sees: a new custom title, or the feed's own once it's cleared.
    const slug = changes.customTitle === undefined ? undefined : await slugForTitle(db, userId, id, changes.customTitle);
    const [row] = await db
        .update(subscriptions)
        .set({ ...changes, ...(slug && { slug }) })
        .where(and(eq(subscriptions.id, id), eq(subscriptions.userId, userId)))
        .returning({ id: subscriptions.id });

    return row;
}

/**
 * A free slug for a subscription's title: the custom title, or (null) the feed's own.
 *
 * @param db - Database to read.
 * @param userId - The signed-in reader.
 * @param id - The subscription's id; its own slug counts as free.
 * @param customTitle - The new custom title, or null when it's cleared.
 * @returns The slug.
 */
async function slugForTitle(db: Database | Transaction, userId: string, id: string, customTitle: string | null): Promise<string> {
    const [own] = customTitle === null
        ? await db
                .select({ title: feeds.title })
                .from(subscriptions)
                .innerJoin(feeds, eq(feeds.id, subscriptions.feedId))
                .where(and(eq(subscriptions.id, id), eq(subscriptions.userId, userId)))
        : [];

    return pickFreeSlug(slugify(customTitle ?? own?.title ?? '', 'feed'), await takenSubscriptionSlugs(db, userId, id));
}

/**
 * The reader's subscriptions with these ids, read and sorted like the list.
 *
 * @param db - Database to read.
 * @param userId - The signed-in reader.
 * @param ids - The subscription ids; ids that aren't the reader's are left out.
 * @param now - The time to judge each feed's health at.
 * @returns The subscriptions.
 */
export async function findSubscriptions(db: Database, userId: string, ids: string[], now = new Date()): Promise<Subscription[]> {
    if (ids.length === 0)
        return [];

    const rows = await selectSubscriptions(db)
        .where(and(eq(subscriptions.userId, userId), inArray(subscriptions.id, ids)))
        .orderBy(DISPLAY_TITLE_ORDER, subscriptions.id);

    return rows.map((row) => toSubscription(row, now));
}

/**
 * The error for a reader at MAX_SUBSCRIPTIONS.
 *
 * @returns `subscription_limit_reached` (409).
 */
export function subscriptionLimitError(): ConflictError {
    return new ConflictError('subscription_limit_reached', `You can follow at most ${MAX_SUBSCRIPTIONS} feeds`);
}

/**
 * Subscriptions joined to their feeds, before filtering.
 *
 * @param db - Database to read.
 * @returns The select; callers add `where` (and `orderBy`).
 */
function selectSubscriptions(db: Database) {
    return db.select(SUBSCRIPTION_COLUMNS).from(subscriptions).innerJoin(feeds, eq(feeds.id, subscriptions.feedId));
}

/**
 * A subscription row as the API sends it.
 *
 * @param row - The selected row.
 * @param now - The time to judge the feed's health at.
 * @returns The subscription with ISO dates, the title to show, an icon and its feed's health.
 */
function toSubscription(row: SubscriptionRow, now: Date): Subscription {
    return {
        id: row.id,
        feedId: row.feedId,
        url: row.url,
        title: row.customTitle ?? row.feedTitle,
        customTitle: row.customTitle,
        slug: row.slug,
        feedTitle: row.feedTitle,
        siteUrl: row.siteUrl,
        iconUrl: iconLink(row.feedId, row.iconHash),
        categoryId: row.categoryId,
        health: deriveRowHealth(row, now),
        lastSuccessAt: row.lastSuccessAt?.toISOString() ?? null,
        lastFetchedAt: row.lastFetchedAt?.toISOString() ?? null,
        lastError: row.lastErrorCode
            ? { code: row.lastErrorCode, message: row.lastErrorMessage ?? '', upstreamStatus: row.lastErrorStatus, retryable: row.lastErrorRetryable }
            : null,
        createdAt: row.createdAt.toISOString(),
        pinPosition: row.pinPosition,
        layout: row.layout,
    };
}

/**
 * One of the reader's subscriptions, read like the list plus the feed's description.
 *
 * @param db - Database to read.
 * @param userId - The signed-in reader.
 * @param id - The subscription's id.
 * @param now - The time to judge the feed's health at.
 * @returns The subscription.
 * @throws {NotFoundError} `subscription_not_found` (404) when it isn't theirs (or was just deleted).
 */
async function findSubscription(db: Database, userId: string, id: string, now: Date): Promise<SubscriptionDetail> {
    const [row] = await db
        .select({ ...SUBSCRIPTION_COLUMNS, description: feeds.description })
        .from(subscriptions)
        .innerJoin(feeds, eq(feeds.id, subscriptions.feedId))
        .where(and(eq(subscriptions.id, id), eq(subscriptions.userId, userId)));

    if (!row)
        throw subscriptionNotFoundError();

    return { ...toSubscription(row, now), description: row.description };
}

/**
 * Rethrows a write's error, turning a vanished category into a 404.
 *
 * @param err - What the insert or update threw.
 * @throws {NotFoundError} `category_not_found` (404) when the category was deleted after assertOwnCategory passed: the
 * same answer as if it had never existed, not a 500.
 * @throws {Error} Anything else, as it is.
 */
function rethrowCategoryGone(err: unknown): never {
    throw isConstraintViolation(err, CATEGORY_FOREIGN_KEY) ? new NotFoundError('category_not_found', 'Category not found') : err;
}
