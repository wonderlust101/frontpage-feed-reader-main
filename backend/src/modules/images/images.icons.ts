import { and, eq, exists, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import type { Database } from '../../db';
import { env } from '../../config/env';
import { HttpError } from '../../errors';
import { fetchFeed, findIconLinks, type FetchFeedOptions } from '../../lib/feed';
import { prepareIcon, type PreparedImage } from '../../lib/images/process';
import { feeds } from '../feeds/feeds.schema';
import { subscriptions } from '../subscriptions/subscriptions.schema';
import { feedIcons } from './images.schema';

export interface IconPassOptions {
    /** The time the pass stamps on each feed it claims. */
    now?: Date;
    /** How many feeds to claim. */
    limit?: number;
    /** Stop starting work at this time (ms since the epoch). */
    deadline?: number;
    isStopping?: () => boolean;
}

export interface IconPassResult {
    /** Feeds whose icon was looked for. */
    checked: number;
    /** Feeds that got a new or changed icon. */
    stored: number;
}

interface ClaimedFeed {
    id: string;
    url: string;
    siteUrl: string | null;
    imageUrl: string | null;
    iconHash: string | null;
}

interface IconSearch {
    icon: PreparedImage | null;
    /** True when the site answered and has no usable icon, so a stored one can go. */
    conclusive: boolean;
}

export const ICON_RECHECK_DAYS = 7;
export const ICONS_PER_PASS = 20;
export const ICON_PASS_CONCURRENCY = 3;

const DAY_MS = 24 * 60 * 60 * 1000;
const ICON_MAX_BYTES = 1024 * 1024;
const MAX_CANDIDATES = 5;
// The source answered that the icon doesn't exist: proof, unlike a timeout or a 5xx.
const GONE_STATUSES = new Set([404, 410]);

/**
 * Finds, stores or removes the icons of followed feeds not checked in 7 days, 3 feeds at a time.
 *
 * @remarks Claimed feeds are stamped first, so a crash never loops on one feed; feeds left when the pass stops come
 * back in 7 days. A failure never touches the feed's health.
 * @param db - Database to update.
 * @param options - The time, how many feeds to claim, a deadline and a stop check.
 * @returns How many feeds were checked and how many got a new icon.
 * @throws {Error} The first error a feed hit (a database error), once every feed has been tried.
 */
export async function refreshDueIcons(db: Database, options: IconPassOptions = {}): Promise<IconPassResult> {
    const { now = new Date(), limit = ICONS_PER_PASS, deadline = Infinity, isStopping = () => false } = options;
    const shouldStop = () => isStopping() || Date.now() >= deadline;
    const result: IconPassResult = { checked: 0, stored: 0 };

    if (shouldStop())
        return result;

    const claimed = await claimDueFeeds(db, now, limit);
    const failures: unknown[] = [];

    /** One worker: checks claimed feeds until none are left or the pass should stop. */
    async function work() {
        while (!shouldStop()) {
            const feed = claimed.shift();

            if (!feed)
                return;

            result.checked++;

            // One feed's database error (e.g. it was deleted mid-pass) must not stop the others.
            try {
                const { icon, conclusive } = await findIcon(feed, shouldStop);

                if (icon && icon.hash !== feed.iconHash) {
                    await storeIcon(db, feed.id, icon);
                    result.stored++;
                } else if (!icon && conclusive && feed.iconHash !== null) {
                    await removeIcon(db, feed.id);
                }
            } catch (err) {
                failures.push(err);
            }
        }
    }

    await Promise.all(Array.from({ length: ICON_PASS_CONCURRENCY }, work));

    if (failures.length > 0)
        throw failures[0];

    return result;
}

/**
 * Stamps up to `limit` followed feeds whose icon is due (never checked first), in one statement.
 *
 * @remarks SKIP LOCKED lets a second server claiming at the same time take other feeds.
 * @param db - Database to claim from.
 * @param now - The stamp.
 * @param limit - How many feeds.
 * @returns The claimed feeds.
 */
async function claimDueFeeds(db: Database, now: Date, limit: number): Promise<ClaimedFeed[]> {
    const isFollowed = exists(
        db
            .select({ one: sql`1` })
            .from(subscriptions)
            .where(eq(subscriptions.feedId, feeds.id)),
    );
    const isDue = or(isNull(feeds.iconCheckedAt), lt(feeds.iconCheckedAt, new Date(now.getTime() - ICON_RECHECK_DAYS * DAY_MS)));
    const due = db
        .select({ id: feeds.id })
        .from(feeds)
        .where(and(isDue, isFollowed))
        .orderBy(sql`${feeds.iconCheckedAt} asc nulls first`)
        .limit(limit)
        .for('update', { skipLocked: true });

    return db
        .update(feeds)
        .set({ iconCheckedAt: now })
        .where(inArray(feeds.id, due))
        .returning({ id: feeds.id, url: feeds.url, siteUrl: feeds.siteUrl, imageUrl: feeds.imageUrl, iconHash: feeds.iconHash });
}

/**
 * Tries the icons the site's home page declares, then its /favicon.ico, then the feed's image, and keeps the first
 * one prepareIcon accepts; a tiny favicon only when none of them is a proper-size icon.
 *
 * @remarks When site_url is a deeper page that declares no icons, the site root is read too (one more request, and
 * only then). When the site can't be reached at all, the feed URL's own host is read instead. A failed read of
 * any page makes the search inconclusive, so a stored icon stays.
 * @param feed - The claimed feed.
 * @param shouldStop - Checked before each candidate.
 * @returns The icon, or null and whether the search proved the site has none.
 */
async function findIcon(feed: ClaimedFeed, shouldStop: () => boolean): Promise<IconSearch> {
    const fetchOptions = { timeoutMs: env.FEED_FETCH_TIMEOUT_MS, allowLoopback: env.FEED_ALLOW_LOOPBACK, userAgent: env.FEED_USER_AGENT };
    const site = feed.siteUrl ?? new URL(feed.url).origin;
    let conclusive = true;
    let isSiteUnreachable = false;

    /**
     * Reads the icons a page declares; a failed fetch makes the search inconclusive.
     *
     * @param pageUrl - The page to read.
     * @returns The declared icon URLs.
     */
    async function readDeclared(pageUrl: string): Promise<string[]> {
        try {
            const page = await fetchFeed(pageUrl, fetchOptions);

            return page.notModified ? [] : findIconLinks(new TextDecoder().decode(page.bytes), page.finalUrl);
        } catch (err) {
            conclusive = false;
            isSiteUnreachable ||= err instanceof HttpError && err.code === 'network';

            return [];
        }
    }

    // A malformed stored site_url makes URL.parse return null; readDeclared's fetch then fails and the search goes on.
    const siteUrl = URL.parse(site);
    let iconSite = site;
    let declared = await readDeclared(site);

    // shortcut: a site_url that is a deeper page (often the feed itself) declares no icons; its root usually does.
    if (siteUrl && declared.length === 0 && (siteUrl.pathname !== '/' || siteUrl.search))
        declared = await readDeclared(new URL('/', siteUrl).href);

    // A feed can name a site we can't reach (Sky Sports names an internal host); the feed's own host is the next best.
    // Only then: a feed hosted elsewhere (FeedBurner) would show its host's icon instead of the site's.
    const feedOrigin = new URL(feed.url).origin;

    if (declared.length === 0 && isSiteUnreachable && URL.parse(site)?.origin !== feedOrigin) {
        iconSite = feedOrigin;
        declared = await readDeclared(feedOrigin);
    }

    const candidates = [...new Set([...declared, URL.parse('/favicon.ico', iconSite)?.href, feed.imageUrl])];
    const picked = await firstIcon(
        candidates.filter((candidate) => candidate != null).slice(0, MAX_CANDIDATES),
        fetchOptions,
        shouldStop,
    );

    return { icon: picked.icon, conclusive: picked.icon !== null || (conclusive && picked.conclusive) };
}

/**
 * The first candidate prepareIcon accepts as a proper-size icon, else the first tiny favicon: a feed's own logo, often
 * a later candidate, beats a 16 px favicon.
 *
 * @param urls - The candidates, best first.
 * @param fetchOptions - How to fetch each.
 * @param shouldStop - Checked before each candidate.
 * @returns The icon or null, and whether every candidate was proved missing or unusable (not failed or skipped).
 */
async function firstIcon(urls: string[], fetchOptions: FetchFeedOptions, shouldStop: () => boolean): Promise<IconSearch> {
    let smallIcon: PreparedImage | null = null;
    let conclusive = true;

    for (const url of urls) {
        if (shouldStop())
            return { icon: smallIcon, conclusive: false };

        try {
            const source = await fetchFeed(url, { ...fetchOptions, maxBytes: ICON_MAX_BYTES });
            const icon = source.notModified ? null : await prepareIcon(source.bytes);

            if (icon && !icon.isPixelArt)
                return { icon, conclusive: true };

            smallIcon ??= icon;
        } catch (err) {
            if (!(err instanceof HttpError && GONE_STATUSES.has(err.upstreamStatus ?? 0)))
                conclusive = false;
        }
    }

    return { icon: smallIcon, conclusive };
}

/**
 * Saves the feed's icon and its hash together.
 *
 * @param db - Database to write to.
 * @param feedId - The feed.
 * @param icon - The prepared icon.
 */
async function storeIcon(db: Database, feedId: string, icon: PreparedImage) {
    await db.transaction(async (tx) => {
        await tx
            .insert(feedIcons)
            .values({ feedId, image: icon.bytes })
            .onConflictDoUpdate({ target: feedIcons.feedId, set: { image: icon.bytes } });
        await tx.update(feeds).set({ iconHash: icon.hash }).where(eq(feeds.id, feedId));
    });
}

/**
 * Deletes the feed's icon and clears its hash together.
 *
 * @param db - Database to write to.
 * @param feedId - The feed.
 */
async function removeIcon(db: Database, feedId: string) {
    await db.transaction(async (tx) => {
        await tx.delete(feedIcons).where(eq(feedIcons.feedId, feedId));
        await tx.update(feeds).set({ iconHash: null }).where(eq(feeds.id, feedId));
    });
}
