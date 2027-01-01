// Finding the feed behind the address a reader typed, which is often their site's.

import { eq } from 'drizzle-orm';
import type { Database } from '../../db';
import { env } from '../../config/env';
import { HttpError, WebPageError } from '../../errors';
import { parseFeedUrl } from '../../lib/feed';
import { ingestFeed } from '../feeds/feeds.ingest';
import { feeds } from '../feeds/feeds.schema';
import { alreadySubscribedError, findSubscriptionId } from './subscriptions.queries';

interface StoredFeed { id: string; lastErrorCode: string | null; lastSuccessAt: Date | null }

interface FoundFeed { feedId: string; foundOn: string | null }

interface Lookup { now: Date; signal: AbortSignal | undefined; timeoutMs?: number }

const FRESH_FETCH_MS = env.FEED_MIN_REFETCH_MINUTES * 60 * 1000;

// Where sites usually keep their feed (WordPress, Jekyll, Hugo, Gatsby, Next.js blogs, NN/g's /feed/rss/), tried from
// the root for a page that links none.
const FEED_PATHS = ['/feed', '/rss', '/feed.xml', '/rss.xml', '/atom', '/atom.xml', '/index.xml', '/feed/rss/'] as const;

// A guessed address gets less time than a real one: most answer at once.
const GUESS_TIMEOUT_MS = Math.min(5_000, env.FEED_FETCH_TIMEOUT_MS);

// Every guess for one subscribe shares this, so slow addresses can't run past the subscribe deadline.
const GUESS_BUDGET_MS = 10_000;

// A guess with less time than this left would only time out; the search ends with "no feed" instead.
const MIN_GUESS_MS = Math.min(1_000, GUESS_TIMEOUT_MS);

// The answers that mean "no feed at this address", so the next one is tried. A body link can point at another host, so
// an address we may not or can't reach counts too, and the budget bounds the time slow ones take. So does one that
// breaks: the reader never typed it, and its error would hide the feed at the next.
const NOT_HERE: ReadonlySet<string> = new Set(['http_4xx', 'http_5xx', 'not_a_feed', 'parse_error', 'too_large', 'invalid_url', 'blocked_url', 'network', 'timeout']);

/**
 * The stored feed at this URL, refusing one the reader already follows before anything is fetched.
 *
 * @param db - Database to read.
 * @param userId - The signed-in reader.
 * @param url - The normalized feed URL.
 * @returns The stored feed's id, last error and last success, or undefined when it isn't stored.
 * @throws {ConflictError} `already_subscribed` (409, with the existing subscription's id).
 */
export async function findUnfollowedFeed(db: Database, userId: string, url: string): Promise<StoredFeed | undefined> {
    const [stored] = await db
        .select({ id: feeds.id, lastErrorCode: feeds.lastErrorCode, lastSuccessAt: feeds.lastSuccessAt })
        .from(feeds)
        .where(eq(feeds.url, url));
    const existingId = stored ? await findSubscriptionId(db, userId, stored.id) : undefined;

    if (existingId)
        throw alreadySubscribedError(existingId);

    return stored;
}

/**
 * The feed at an address: its own, the one its page links in its `<head>`, or the one at its site's usual addresses.
 *
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param url - The normalized address.
 * @param stored - The stored feed at that address, if any ({@link findUnfollowedFeed}).
 * @param lookup - The time of the subscribe, and what aborts the fetches.
 * @returns The feed's id, and the page it was found on (null when the address was the feed's own).
 * @throws {HttpError} The feed's or the page's error, or `already_subscribed` (409) for a feed the reader follows.
 */
export async function findFeed(db: Database, userId: string, url: string, stored: StoredFeed | undefined, lookup: Lookup): Promise<FoundFeed> {
    try {
        return { feedId: await storedOrIngestedFeedId(db, url, stored, lookup), foundOn: null };
    } catch (err) {
        if (!(err instanceof WebPageError))
            throw err;

        if (!err.feedLink)
            return { feedId: await feedAtUsualAddress(db, userId, err, lookup), foundOn: err.pageUrl };

        // One hop: a page's feed link that leads to another page is refused as that page's error.
        const linkedUrl = parseFeedUrl(err.feedLink).href;

        return { feedId: await storedOrIngestedFeedId(db, linkedUrl, await findUnfollowedFeed(db, userId, linkedUrl), lookup), foundOn: err.pageUrl };
    }
}

/**
 * The feed at one of a page's body feed links on its own site, else at one of the site's usual feed addresses
 * (FEED_PATHS, from its root), else at a body link to another site, for a page that links none in its `<head>`. They
 * are tried in turn, each with a shorter timeout, all within GUESS_BUDGET_MS; the first that holds a feed wins, and an
 * address that times out counts as no feed there.
 *
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param page - The page's WebPageError: its final URL and the feed links in its body.
 * @param lookup - The time of the subscribe, and what aborts the search.
 * @returns The feed's id.
 * @throws {WebPageError} `not_a_feed` (422, "No feed on this site or at its usual feed addresses") when none holds one,
 * or the budget runs out.
 * @throws {HttpError} Anything that isn't "no feed here" ends the search as it is: a busy host, or a feed the reader
 * already follows (`already_subscribed`).
 */
async function feedAtUsualAddress(db: Database, userId: string, page: WebPageError, { now, signal }: Lookup): Promise<string> {
    // The site's own links and addresses first: a link to another site (a blogroll, a forum post) is only a last resort.
    // The same site ignores a leading "www.", as permanent redirects do (feeds.merge.ts).
    const siteOf = (url: string) => URL.parse(url)?.hostname.replace(/^www\./, '');
    const isSameSite = (link: string) => siteOf(link) === siteOf(page.pageUrl);
    const candidates = new Set([
        ...page.bodyLinks.filter(isSameSite),
        ...FEED_PATHS.map((path) => new URL(path, page.pageUrl).href),
        ...page.bodyLinks.filter((link) => !isSameSite(link)),
    ]);
    const deadline = Date.now() + GUESS_BUDGET_MS;

    for (const candidate of candidates) {
        const timeoutMs = Math.min(GUESS_TIMEOUT_MS, deadline - Date.now());

        if (timeoutMs < MIN_GUESS_MS)
            break;

        try {
            const url = parseFeedUrl(candidate).href;

            return await storedOrIngestedFeedId(db, url, await findUnfollowedFeed(db, userId, url), { now, signal, timeoutMs });
        } catch (err) {
            if (!(err instanceof HttpError) || !NOT_HERE.has(err.code))
                throw err;
        }
    }

    throw new WebPageError(page.pageUrl, null, { checkedPaths: true });
}

/**
 * The feed to subscribe to: the stored one when it was fetched recently, otherwise fetched and stored now.
 *
 * @param db - Database to write.
 * @param url - The normalized feed URL.
 * @param stored - The stored feed at that URL, if any.
 * @param lookup - The time of the subscribe, what aborts the fetch, and a shorter download timeout for a guessed address.
 * @returns The feed's id.
 * @throws {HttpError} The feed's error from ingestFeed (a WebPageError for a web page).
 */
async function storedOrIngestedFeedId(db: Database, url: string, stored: StoredFeed | undefined, { now, signal, timeoutMs }: Lookup): Promise<string> {
    if (stored && isRecentlySuccessful(stored, now))
        return stored.id;

    return (await ingestFeed(db, url, { now, signal, timeoutMs, isTrial: true })).feedId;
}

/**
 * Whether a stored feed can be reused instead of fetched again.
 *
 * @param feed - The stored feed's last error and last success.
 * @param now - The time of the subscribe.
 * @returns True when its last fetch succeeded within FEED_MIN_REFETCH_MINUTES.
 */
function isRecentlySuccessful(feed: StoredFeed, now: Date): boolean {
    if (feed.lastErrorCode || !feed.lastSuccessAt)
        return false;

    return now.getTime() - feed.lastSuccessAt.getTime() < FRESH_FETCH_MS;
}
