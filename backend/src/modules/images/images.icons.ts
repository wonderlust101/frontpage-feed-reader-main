import { and, eq, exists, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { CATALOGUE } from '@frontpage/shared/catalogue';
import type { Database } from '../../db';
import { env } from '../../config/env';
import { HttpError } from '../../errors';
import { fetchFeed, findIconLinks, type FetchFeedOptions } from '../../lib/feed';
import { ICON_SIZE, PIXEL_ART_MAX_SIDE, prepareIcon, type PreparedIcon } from '../../lib/images/process';
import { feeds, starterFeeds } from '../feeds/feeds.schema';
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
    /** Icon URLs to use before asking the site, by feed URL; the catalogue's own by default. */
    catalogueIcons?: ReadonlyMap<string, string>;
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
    icon: PreparedIcon | null;
    /** True when every place answered, so the result can replace or remove a stored icon. */
    conclusive: boolean;
}

interface CandidateSearch extends IconSearch {
    /** True when a fetch failed in a way that may pass (HttpError.retryable). */
    isTemporary: boolean;
}

export const ICON_RECHECK_DAYS = 7;
export const ICONS_PER_PASS = 20;
export const ICON_PASS_CONCURRENCY = 3;

const DAY_MS = 24 * 60 * 60 * 1000;
const ICON_MAX_BYTES = 1024 * 1024;
// The source answered that the icon doesn't exist: proof, unlike a timeout or a 5xx.
const GONE_STATUSES = new Set([404, 410]);
const CATALOGUE_ICONS = new Map(CATALOGUE.flatMap(({ feeds: list }) => list.flatMap(({ feedUrl, iconUrl }) => iconUrl ? [[feedUrl, iconUrl] as const] : [])));

/**
 * Finds, stores or removes the icons of followed and starter feeds not checked in 7 days, 3 feeds at a time.
 *
 * @remarks Claimed feeds are stamped first, so a crash never loops on one feed; feeds left when the pass stops (a deploy)
 * are due again at once. A failure never touches the feed's health.
 * @param db - Database to update.
 * @param options - The time, how many feeds to claim, a deadline, a stop check and the catalogue's icon URLs.
 * @returns How many feeds were checked and how many got a new icon.
 * @throws {Error} The first error a feed hit (a database error), once every feed has been tried.
 */
export async function refreshDueIcons(db: Database, options: IconPassOptions = {}): Promise<IconPassResult> {
    const { now = new Date(), limit = ICONS_PER_PASS, deadline = Infinity, isStopping = () => false, catalogueIcons = CATALOGUE_ICONS } = options;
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
                const { icon, conclusive } = await findIcon(feed, shouldStop, catalogueIcons.get(feed.url));

                // The place that didn't answer may hold a better icon: only a sharp one replaces what is stored.
                const canStore = conclusive || feed.iconHash === null || (icon?.side ?? 0) >= ICON_SIZE;

                if (icon && canStore && icon.hash !== feed.iconHash) {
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

    if (claimed.length > 0)
        await db.update(feeds).set({ iconCheckedAt: null }).where(inArray(feeds.id, claimed.map((feed) => feed.id)));

    if (failures.length > 0)
        throw failures[0];

    return result;
}

/**
 * Stamps up to `limit` followed or starter feeds whose icon is due (never checked first), in one statement.
 *
 * @remarks SKIP LOCKED lets a second server claiming at the same time take other feeds.
 * @param db - Database to claim from.
 * @param now - The stamp.
 * @param limit - How many feeds.
 * @returns The claimed feeds.
 */
async function claimDueFeeds(db: Database, now: Date, limit: number): Promise<ClaimedFeed[]> {
    const isFollowed = exists(db.select({ one: sql`1` }).from(subscriptions).where(eq(subscriptions.feedId, feeds.id)));
    const isStarter = exists(db.select({ one: sql`1` }).from(starterFeeds).where(eq(starterFeeds.feedId, feeds.id)));
    const isDue = or(isNull(feeds.iconCheckedAt), lt(feeds.iconCheckedAt, new Date(now.getTime() - ICON_RECHECK_DAYS * DAY_MS)));
    const due = db
        .select({ id: feeds.id })
        .from(feeds)
        .where(and(isDue, or(isFollowed, isStarter)))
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
 * Takes the icon the catalogue names, if any. Else finds the sharpest of the site's icons: the ones its home page
 * declares, /apple-touch-icon.png and /favicon.ico. The feed's own image only comes in when the site has none, or just a
 * tiny favicon.
 *
 * @remarks When site_url is a deeper page that declares no icons, the site root is read too (one more request, and
 * only then). When the site can't be reached at all, the feed URL's own host is read instead. A failed read of
 * any page, or of the catalogue's icon, makes the search inconclusive: a stored icon stays unless a sharp one is found.
 * @param feed - The claimed feed.
 * @param shouldStop - Checked before each page and candidate.
 * @param catalogueIcon - The icon URL the catalogue names for this feed.
 * @returns The icon or null, and whether every place answered.
 */
async function findIcon(feed: ClaimedFeed, shouldStop: () => boolean, catalogueIcon?: string): Promise<IconSearch> {
    const fetchOptions = { timeoutMs: env.FEED_FETCH_TIMEOUT_MS, allowLoopback: env.FEED_ALLOW_LOOPBACK, userAgent: env.FEED_USER_AGENT };
    let conclusive = true;

    if (catalogueIcon) {
        const named = await sharpestIcon([catalogueIcon], fetchOptions, shouldStop);

        // Out of reach for now: a stored icon stays, rather than the site's worse one for a week.
        if (named.icon || (named.isTemporary && feed.iconHash))
            return named;

        // A refusal (403) isn't proof the icon is gone, so the site can't remove a stored one or swap in a tiny one.
        conclusive = named.conclusive;
    }

    const site = feed.siteUrl ?? new URL(feed.url).origin;
    let isSiteUnreachable = false;

    /**
     * Reads the icons a page declares; a failed fetch, or stopping, makes the search inconclusive.
     *
     * @param pageUrl - The page to read.
     * @returns The declared icon URLs.
     */
    async function readDeclared(pageUrl: string): Promise<string[]> {
        if (shouldStop()) {
            conclusive = false;

            return [];
        }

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

    const wellKnown = ['/apple-touch-icon.png', '/favicon.ico'].map((path) => URL.parse(path, iconSite)?.href);
    const candidates = [...new Set([...declared, ...wellKnown])].filter((candidate) => candidate != null);
    let picked: IconSearch = await sharpestIcon(candidates, fetchOptions, shouldStop);

    if (feed.imageUrl && (!picked.icon || picked.icon.side <= PIXEL_ART_MAX_SIDE)) {
        const own = await sharpestIcon([feed.imageUrl], fetchOptions, shouldStop, picked.icon);

        picked = { icon: own.icon, conclusive: picked.conclusive && own.conclusive };
    }

    return { icon: picked.icon, conclusive: conclusive && picked.conclusive };
}

/**
 * The first candidate at least as large as the icon we store, else the largest of them. It goes by the real size: what a
 * page declares is often missing or wrong.
 *
 * @param urls - The candidates, likely best first.
 * @param fetchOptions - How to fetch each.
 * @param shouldStop - Checked before each candidate.
 * @param best - An icon found earlier, kept unless a candidate is larger.
 * @returns The icon or null, whether every candidate was read or proved missing (not failed or skipped), and whether a
 * failure may pass.
 */
async function sharpestIcon(
    urls: string[],
    fetchOptions: FetchFeedOptions,
    shouldStop: () => boolean,
    best: PreparedIcon | null = null,
): Promise<CandidateSearch> {
    let icon = best;
    let conclusive = true;
    let isTemporary = false;

    for (const url of urls) {
        if (shouldStop())
            return { icon, conclusive: false, isTemporary };

        try {
            const source = await fetchFeed(url, { ...fetchOptions, maxBytes: ICON_MAX_BYTES });
            const candidate = source.notModified ? null : await prepareIcon(source.bytes);

            if (candidate && candidate.side > (icon?.side ?? 0))
                icon = candidate;

            if (icon && icon.side >= ICON_SIZE)
                break;
        } catch (err) {
            if (!(err instanceof HttpError && GONE_STATUSES.has(err.upstreamStatus ?? 0)))
                conclusive = false;

            isTemporary ||= err instanceof HttpError && err.retryable;
        }
    }

    return { icon, conclusive, isTemporary };
}

/**
 * Saves the feed's icon and its hash together.
 *
 * @param db - Database to write to.
 * @param feedId - The feed.
 * @param icon - The prepared icon.
 */
async function storeIcon(db: Database, feedId: string, icon: PreparedIcon) {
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
