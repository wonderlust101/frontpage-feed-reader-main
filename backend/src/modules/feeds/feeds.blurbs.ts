import { and, eq, exists, gt, inArray, isNotNull, isNull, lte, ne, type SQL, sql } from 'drizzle-orm';
import type { Database } from '../../db';
import { env } from '../../config/env';
import { SUMMARY_MAX, decodeFeed, excerpt, fetchFeed, findLeadParagraph, findPageDescription, withoutTitle } from '../../lib/feed';
import { items } from '../items/items.schema';
import { hostLimiter } from './feeds.fetch';
import { feeds } from './feeds.schema';
import { subscriptions } from '../subscriptions/subscriptions.schema';

export interface BlurbPassOptions {
    /** The time the pass stamps on each item it claims. */
    now?: Date;
    /** How many items to claim. */
    limit?: number;
    /** Stop starting work at this time (ms since the epoch). */
    deadline?: number;
    isStopping?: () => boolean;
}

export interface BlurbPassResult {
    /** Items whose page was read. */
    checked: number;
    /** Items that got a summary from it. */
    filled: number;
}

/** What an article's page offers as a summary, each cleaned as an excerpt. */
interface PageSummaries {
    /** Its description for link previews. */
    description: string | null;
    /** Its first real paragraph ({@link findLeadParagraph}). */
    lead: string | null;
}

interface ClaimedItem {
    id: string;
    feedId: string;
    url: string;
    title: string;
}

export const BLURBS_PER_PASS = 30;
// No feed takes more than this many of a pass's items, so one feed (a hostile one linking a slow host) can't starve the rest.
export const BLURBS_PER_FEED = 10;
export const BLURB_PASS_CONCURRENCY = 3;
// Only recent articles: a new feed's back catalogue isn't worth a page fetch each.
export const BLURB_MAX_AGE_DAYS = 7;
// A page's <head>, where its description lives, nearly always fits, and so does the start of its article, where the first
// paragraph is; heavy pages (YouTube) need more than 64 KB.
export const PAGE_READ_BYTES = 256 * 1024;

const DAY_MS = 24 * 60 * 60 * 1000;
const PAGE_TIMEOUT_MS = 8_000;
// A busy host gives its slot back quickly; the item is then left for the next pass instead.
const HOST_WAIT_MS = 2_000;

/**
 * Gives recent items whose feed sent no usable summary (Hacker News, Hugging Face) the description their article's page
 * gives for link previews, or its first paragraph when that description is missing or the site's tagline, up to 30
 * items a pass, 3 at a time.
 *
 * @remarks Claimed items are stamped first, so each page is read once (a crash or a failed page is never retried); an
 * item whose host was busy, or that the pass stopped before reading, is unstamped for the next pass. A stop waits for
 * the pages in flight (at most the 2 s host wait and the 8 s page timeout). The summary is only written while the item still has none,
 * so a feed that sent its own text in the meantime keeps it.
 * @param db - Database to update.
 * @param options - The time, how many items to claim, a deadline and a stop check.
 * @returns How many pages were read and how many items got a summary.
 * @throws {Error} The first database error an item hit, once every item has been tried.
 */
export async function fillDueBlurbs(db: Database, options: BlurbPassOptions = {}): Promise<BlurbPassResult> {
    const { now = new Date(), limit = BLURBS_PER_PASS, deadline = Infinity, isStopping = () => false } = options;
    const shouldStop = () => isStopping() || Date.now() >= deadline;
    const result: BlurbPassResult = { checked: 0, filled: 0 };

    if (shouldStop())
        return result;

    const claimed = await claimDueItems(db, now, limit);
    const failures: unknown[] = [];

    /** One worker: reads claimed items' pages until none are left or the pass should stop. */
    async function work() {
        while (!shouldStop()) {
            const item = claimed.shift();

            if (!item)
                return;

            // One item's database error must not stop the others.
            try {
                const found = await readBlurb(item.url, item.title);

                if (found === BUSY) {
                    await db.update(items).set({ pageCheckedAt: null }).where(eq(items.id, item.id));
                    continue;
                }

                result.checked++;

                // The description first; its first paragraph when that is missing or the site's tagline.
                const blurb =
                    found?.description && !(await isSiteTagline(db, item, found.description))
                        ? found.description
                        : found?.lead && !(await isRepeatedLead(db, item, found.lead))
                            ? found.lead
                            : null;

                if (blurb) {
                    // Only while it still has none: the feed's own summary, if it arrived meanwhile, wins.
                    const written = await db
                        .update(items)
                        .set({ summary: blurb })
                        .where(and(eq(items.id, item.id), eq(items.summary, '')))
                        .returning({ id: items.id });

                    result.filled += written.length;
                }
            } catch (err) {
                failures.push(err);
            }
        }
    }

    await Promise.all(Array.from({ length: BLURB_PASS_CONCURRENCY }, work));

    // Items the pass stopped before (deadline, shutdown) were stamped but never read; unstamped, the next pass takes them.
    if (claimed.length > 0)
        await db.update(items).set({ pageCheckedAt: null }).where(inArray(items.id, claimed.map((item) => item.id)));

    if (failures.length > 0)
        throw failures[0];

    return result;
}

const BUSY = Symbol('busy');

// A description that only says who wrote it where ("A Blog post by Arm on Hugging Face").
const BYLINE_ONLY = /^An? [\p{L} -]{1,30} by .{1,60} on [^.]{1,40}\.?$/u;

/**
 * Whether a page's description is the site's tagline rather than the article's: the feed's known tagline, or the same
 * text another of its items already got from its page. A newly found tagline is remembered on the feed. The items that
 * got it lose it and are due again, so the next pass gives them their page's first paragraph instead.
 *
 * @remarks Two pages read at once can both store the tagline before either is checked: the next item that meets it, as
 * a known tagline or a repeat, takes it off them too. A re-read item meets the known tagline and is stamped again, so
 * it is read once more at most.
 * @param db - The database.
 * @param item - The item whose page gave `blurb`.
 * @param blurb - The page's description, as it would be stored.
 * @returns True when `blurb` must not be stored.
 */
async function isSiteTagline(db: Database, item: ClaimedItem, blurb: string): Promise<boolean> {
    const [feed] = await db.select({ pageTagline: feeds.pageTagline }).from(feeds).where(eq(feeds.id, item.feedId));
    const isKnown = feed?.pageTagline === blurb;

    if (!isKnown && !(await hasPageCopy(db, item, blurb)))
        return false;

    await db.transaction(async (tx) => {
        if (!isKnown)
            await tx.update(feeds).set({ pageTagline: blurb }).where(eq(feeds.id, item.feedId));

        await tx.update(items).set({ summary: '', pageCheckedAt: null }).where(pageCopies(item, blurb));
    });

    return true;
}

/**
 * Whether a page's first paragraph is one another item of the feed already got: then it is the site's, not the
 * article's, and it is taken off that item too. Unlike a tagline it is never remembered, and the items are not read
 * again: the feed has one tagline column, and a repeated paragraph must not take the description's place there.
 *
 * @param db - The database.
 * @param item - The item whose page gave `lead`.
 * @param lead - The first paragraph, as it would be stored.
 * @returns True when `lead` must not be stored.
 */
async function isRepeatedLead(db: Database, item: ClaimedItem, lead: string): Promise<boolean> {
    if (!(await hasPageCopy(db, item, lead)))
        return false;

    await db.update(items).set({ summary: '' }).where(pageCopies(item, lead));

    return true;
}

/**
 * Whether another item of the feed already has `text` as the summary its page gave.
 *
 * @param db - The database.
 * @param item - The item being filled.
 * @param text - The summary it would get.
 * @returns True when another item has it.
 */
async function hasPageCopy(db: Database, item: ClaimedItem, text: string): Promise<boolean> {
    const [copy] = await db.select({ id: items.id }).from(items).where(and(pageCopies(item, text), ne(items.id, item.id))).limit(1);

    return copy !== undefined;
}

/**
 * The feed's items whose summary is `text` and came from their page.
 *
 * @param item - An item of the feed.
 * @param text - The summary.
 * @returns The condition.
 */
function pageCopies(item: ClaimedItem, text: string): SQL | undefined {
    return and(eq(items.feedId, item.feedId), eq(items.summary, text), isNotNull(items.pageCheckedAt));
}

/**
 * The summary an article's page gives: its description, without GitHub's stock sentence, as an excerpt. A description
 * that only says who wrote it where, or only repeats the title, is no summary. One that starts with the title is kept
 * whole: the title is often the sentence's subject ("Gemini Titanium is our new model").
 *
 * @param pageHtml - The page, or its start, decoded.
 * @param title - The item's title.
 * @returns The summary, or null when the page gives none.
 */
export function pageBlurb(pageHtml: string, title: string): string | null {
    // GitHub's own sentence says nothing about the repository; what's before it does.
    const text = findPageDescription(pageHtml)?.replace(/ ?Contribute to \S+ development by creating an account on GitHub\.$/, '');

    if (!text || BYLINE_ONLY.test(text) || !withoutTitle(text, title))
        return null;

    return excerpt(text, SUMMARY_MAX) || null;
}

/**
 * The summary an article's page gives in its first real paragraph, as an excerpt; null when it has none or the
 * paragraph only repeats the title.
 *
 * @param pageHtml - The page, or its start, decoded.
 * @param title - The item's title.
 * @returns The summary, or null.
 */
export function pageLead(pageHtml: string, title: string): string | null {
    const lead = findLeadParagraph(pageHtml);

    return lead && withoutTitle(lead, title) ? excerpt(lead, SUMMARY_MAX) || null : null;
}

/**
 * What an article's page offers as a summary: its cleaned description and its first paragraph.
 *
 * @param url - The article's link.
 * @param title - The item's title, which the summary must say more than.
 * @returns Both, null when the page can't be read, or BUSY when its host had no free slot.
 */
async function readBlurb(url: string, title: string): Promise<PageSummaries | null | typeof BUSY> {
    const host = URL.parse(url)?.hostname;
    const release = host ? await hostLimiter.acquire(host, HOST_WAIT_MS) : null;

    if (!release)
        return host ? BUSY : null;

    try {
        const page = await fetchFeed(url, {
            timeoutMs: PAGE_TIMEOUT_MS,
            readAtMost: PAGE_READ_BYTES,
            userAgent: env.FEED_USER_AGENT,
            allowLoopback: env.FEED_ALLOW_LOOPBACK,
        });

        if (page.notModified)
            return null;

        const pageHtml = decodeFeed(page.bytes, page.contentType);

        return { description: pageBlurb(pageHtml, title), lead: pageLead(pageHtml, title) };
    } catch {
        // A page that fails (blocked, gone, slow, too odd to read) just leaves the item with its title.
        return null;
    } finally {
        release();
    }
}

/**
 * Stamps up to `limit` items that are due, newest first and at most 10 per feed, in one statement: no summary, a link,
 * never checked, first seen in the last 7 days, in a feed someone follows.
 *
 * @remarks SKIP LOCKED lets a second server claiming at the same time take other items. The partial index
 * items_blurb_due_idx holds only items with no summary and no check yet, a small share of `items`.
 * @param db - Database to claim from.
 * @param now - The stamp.
 * @param limit - How many items.
 * @returns The claimed items.
 */
async function claimDueItems(db: Database, now: Date, limit: number): Promise<ClaimedItem[]> {
    const isFollowed = exists(
        db
            .select({ one: sql`1` })
            .from(subscriptions)
            .where(eq(subscriptions.feedId, items.feedId)),
    );
    // Each feed's newest due items, ranked; FOR UPDATE can't sit next to a window function, so the lock is taken below.
    const ranked = db
        .select({ id: items.id, rank: sql<number>`row_number() over (partition by ${items.feedId} order by ${items.firstSeenAt} desc)`.as('rank') })
        .from(items)
        .where(
            and(
                eq(items.summary, ''),
                isNull(items.pageCheckedAt),
                isNotNull(items.url),
                gt(items.firstSeenAt, new Date(now.getTime() - BLURB_MAX_AGE_DAYS * DAY_MS)),
                isFollowed,
            ),
        )
        .as('ranked');
    const fewPerFeed = db.select({ id: ranked.id }).from(ranked).where(lte(ranked.rank, BLURBS_PER_FEED));
    const due = db
        .select({ id: items.id })
        .from(items)
        // = any(array(…)) reads the few ids first and finds them by primary key; IN (…) let the planner scan all of items.
        .where(sql`${items.id} = any(array(${fewPerFeed}))`)
        .orderBy(sql`${items.firstSeenAt} desc`)
        .limit(limit)
        .for('update', { skipLocked: true });

    const rows = await db
        .update(items)
        .set({ pageCheckedAt: now })
        .where(inArray(items.id, due))
        .returning({ id: items.id, feedId: items.feedId, url: items.url, title: items.title });

    return rows.flatMap((row) => (row.url ? [{ id: row.id, feedId: row.feedId, url: row.url, title: row.title }] : []));
}
