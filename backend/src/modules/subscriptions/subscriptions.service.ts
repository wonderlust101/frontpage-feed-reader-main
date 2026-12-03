import { and, eq, inArray, sql } from 'drizzle-orm';
import { MAX_SUBSCRIPTIONS, type SubscribeRequest, type Subscription, type SubscriptionDetail, type UpdateSubscriptionRequest } from '@frontpage/shared';
import type { Database } from '../../db';
import { env } from '../../config/env';
import { feedIconUrl, parseFeedUrl } from '../../lib/feed';
import { ConflictError, HttpError, NotFoundError, TooManyRequestsError } from '../../errors';
import { isConstraintViolation } from '../../lib/error-code';
import { assertOwnCategory } from '../categories/categories.queries';
import { deriveRowHealth, FEED_HEALTH_COLUMNS } from '../feeds/feeds.health';
import { ingestFeed } from '../feeds/feeds.ingest';
import { feeds } from '../feeds/feeds.schema';
import { findSubscriptionId } from './subscriptions.queries';
import { subscriptions } from './subscriptions.schema';

type SubscriptionRow = Awaited<ReturnType<typeof selectSubscriptions>>[number];

const FRESH_FETCH_MS = env.FEED_MIN_REFETCH_MINUTES * 60 * 1000;

const SUBSCRIPTION_COLUMNS = {
    id: subscriptions.id,
    feedId: subscriptions.feedId,
    customTitle: subscriptions.customTitle,
    categoryId: subscriptions.categoryId,
    pinPosition: subscriptions.pinPosition,
    createdAt: subscriptions.createdAt,
    url: feeds.url,
    feedTitle: feeds.title,
    siteUrl: feeds.siteUrl,
    imageUrl: feeds.imageUrl,
    lastFetchedAt: feeds.lastFetchedAt,
    lastErrorMessage: feeds.lastErrorMessage,
    lastErrorStatus: feeds.lastErrorStatus,
    lastErrorRetryable: feeds.lastErrorRetryable,
    ...FEED_HEALTH_COLUMNS,
};

const CATEGORY_FOREIGN_KEY = 'subscriptions_category_id_categories_id_fk';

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
 * otherwise the feed is fetched and stored first.
 *
 * @remarks The (reader, feed) unique key turns two racing subscribes into one subscription and a 409.
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param input - The feed URL as typed, and an optional category.
 * @param now - The time of the subscribe.
 * @returns The new subscription, with its feed's description.
 * @throws {HttpError} The feed's error (e.g. `invalid_url`, `not_a_feed`).
 * @throws {NotFoundError} `category_not_found` (404) for a category that isn't the reader's.
 * @throws {ConflictError} `already_subscribed` (409, with the existing subscription's id) or
 * `subscription_limit_reached` (409).
 */
export async function subscribe(db: Database, userId: string, input: SubscribeRequest, now = new Date()): Promise<SubscriptionDetail> {
    const url = parseFeedUrl(input.url).href;
    const categoryId = input.categoryId ?? null;

    if (categoryId)
        await assertOwnCategory(db, userId, categoryId);

    // A feed the reader already follows is refused before anything is fetched.
    const [stored] = await db
        .select({ id: feeds.id, lastErrorCode: feeds.lastErrorCode, lastSuccessAt: feeds.lastSuccessAt })
        .from(feeds)
        .where(eq(feeds.url, url));
    const existingId = stored ? await findSubscriptionId(db, userId, stored.id) : undefined;

    if (existingId)
        throw alreadySubscribedError(existingId);

    // shortcut: two subscribes at once can both pass this check and reach MAX_SUBSCRIPTIONS + 1; lock the user row if it must be exact.
    if (await db.$count(subscriptions, eq(subscriptions.userId, userId)) >= MAX_SUBSCRIPTIONS)
        throw subscriptionLimitError();

    let feedId: string;

    if (stored && isRecentlySuccessful(stored, now)) {
        feedId = stored.id;
    } else {
        const ingested = await ingestFeed(db, url, { now });

        feedId = ingested.feedId;
    }

    const [created] = await db
        .insert(subscriptions)
        .values({ userId, feedId, categoryId })
        .onConflictDoNothing({ target: [subscriptions.userId, subscriptions.feedId] })
        .returning({ id: subscriptions.id })
        .catch(rethrowCategoryGone);

    if (!created)
        throw alreadySubscribedError(await findSubscriptionId(db, userId, feedId));

    return findSubscription(db, userId, created.id, now);
}

/**
 * Fetches a failing feed now. A healthy one is answered as it is, without a fetch.
 *
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param id - The subscription's id.
 * @param now - The time of the retry.
 * @returns The subscription after the fetch; a feed that still fails is answered with its new error, not thrown.
 * @throws {NotFoundError} `not_found` (404) when the subscription isn't the reader's.
 * @throws {TooManyRequestsError} `rate_limited` (429) when the feed's host is busy.
 */
export async function retrySubscription(db: Database, userId: string, id: string, now = new Date()): Promise<SubscriptionDetail> {
    const subscription = await findSubscription(db, userId, id, now);

    if (!subscription.lastError)
        return subscription;

    try {
        await ingestFeed(db, subscription.url, { now, manual: true });
    } catch (err) {
        // ingestFeed has already stored the feed's own failure; a busy host (stored nothing) and bugs still reach the reader.
        if (!(err instanceof HttpError) || err instanceof TooManyRequestsError)
            throw err;
    }

    return findSubscription(db, userId, id, now);
}

/**
 * Renames or moves one of the reader's subscriptions; fields missing from `changes` stay as they are.
 *
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param id - The subscription's id.
 * @param changes - A custom title ("" or null clears it) and/or a category (null = Uncategorized).
 * @param now - The time to judge the feed's health at.
 * @returns The updated subscription.
 * @throws {NotFoundError} `category_not_found` or `not_found` (404) for anything that isn't the reader's.
 */
export async function updateSubscription(
    db: Database,
    userId: string,
    id: string,
    changes: UpdateSubscriptionRequest,
    now = new Date(),
): Promise<SubscriptionDetail> {
    if (changes.categoryId)
        await assertOwnCategory(db, userId, changes.categoryId);

    const [updated] = await db
        .update(subscriptions)
        .set(changes)
        .where(and(eq(subscriptions.id, id), eq(subscriptions.userId, userId)))
        .returning({ id: subscriptions.id })
        .catch(rethrowCategoryGone);

    if (!updated)
        throw subscriptionNotFoundError();

    return findSubscription(db, userId, updated.id, now);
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
 * The error for a subscription that isn't the reader's.
 *
 * @returns `not_found` (404).
 */
export function subscriptionNotFoundError(): NotFoundError {
    return new NotFoundError('not_found', 'Subscription not found');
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
        feedTitle: row.feedTitle,
        siteUrl: row.siteUrl,
        iconUrl: feedIconUrl(row.imageUrl, row.siteUrl),
        categoryId: row.categoryId,
        health: deriveRowHealth(row, now),
        lastSuccessAt: row.lastSuccessAt?.toISOString() ?? null,
        lastFetchedAt: row.lastFetchedAt?.toISOString() ?? null,
        lastError: row.lastErrorCode
            ? { code: row.lastErrorCode, message: row.lastErrorMessage ?? '', status: row.lastErrorStatus, retryable: row.lastErrorRetryable }
            : null,
        createdAt: row.createdAt.toISOString(),
        pinPosition: row.pinPosition,
    };
}

/**
 * The error for a feed the reader already follows.
 *
 * @param subscriptionId - Their existing subscription, when known.
 * @returns `already_subscribed` (409) pointing at it.
 */
function alreadySubscribedError(subscriptionId: string | undefined) {
    return new ConflictError('already_subscribed', 'You already follow this feed', { subscriptionId });
}

/**
 * Whether a stored feed can be reused instead of fetched again.
 *
 * @param feed - The stored feed's last error and last success.
 * @param now - The time of the subscribe.
 * @returns True when its last fetch succeeded within FEED_MIN_REFETCH_MINUTES.
 */
function isRecentlySuccessful(feed: { lastErrorCode: string | null; lastSuccessAt: Date | null }, now: Date): boolean {
    if (feed.lastErrorCode || !feed.lastSuccessAt)
        return false;

    return now.getTime() - feed.lastSuccessAt.getTime() < FRESH_FETCH_MS;
}

/**
 * One of the reader's subscriptions, read like the list plus the feed's description.
 *
 * @param db - Database to read.
 * @param userId - The signed-in reader.
 * @param id - The subscription's id.
 * @param now - The time to judge the feed's health at.
 * @returns The subscription.
 * @throws {NotFoundError} `not_found` (404) when it isn't theirs (or was just deleted).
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
