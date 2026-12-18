import { and, eq, exists, gt, inArray, isNotNull, isNull, lte, ne, or, type SQL, sql } from 'drizzle-orm';
import type { Database } from '../../db';
import { env } from '../../config/env';
import {
    SUMMARY_MAX,
    decodeFeed,
    excerpt,
    fetchFeed,
    findImageAlts,
    findLeadParagraph,
    findPageDescription,
    undescribedImageKeys,
    withoutTitle,
} from '../../lib/feed';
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

/** What an article's page offers for what its feed left out. */
interface PageFindings {
    /** Its description for link previews, cleaned as an excerpt. */
    description: string | null;
    /** Its first real paragraph ({@link findLeadParagraph}), cleaned as an excerpt. */
    lead: string | null;
    /** The alt text it gives the item's undescribed images, by picture key ({@link findImageAlts}). */
    imageAlts: Map<string, string>;
}

interface ClaimedItem {
    id: string;
    feedId: string;
    url: string;
    title: string;
    summary: string;
    contentHtml: string;
    hasUndescribedImages: boolean;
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
 * gives for link previews, or its first paragraph when that description is missing or the site's tagline; and whole
 * articles whose images the feed left without alt (Smashing Magazine) the alt text the page gives them. Up to 30 items
 * a pass, 3 at a time; one page read serves both.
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
                const wanted = new Set(item.hasUndescribedImages ? undescribedImageKeys(item.contentHtml) : []);
                // An item claimed only for its images keeps its summary, and never feeds the site-text memory.
                const needsSummary = item.summary === '';
                const found = await readArticlePage(item.url, item.title, wanted, needsSummary);

                if (found === BUSY) {
                    await db.update(items).set({ pageCheckedAt: null }).where(eq(items.id, item.id));
                    continue;
                }

                result.checked++;

                if (needsSummary)
                    result.filled += await fillSummary(db, item, found);

                // Only while it keeps the link that was read: ingest may have moved it to a new page meanwhile.
                if (found?.imageAlts.size)
                    await db
                        .update(items)
                        .set({ imageAlts: Object.fromEntries(found.imageAlts) })
                        .where(and(eq(items.id, item.id), eq(items.url, item.url)));
            } catch (err) {
                failures.push(err);
            }
        }
    }

    await Promise.all(Array.from({ length: BLURB_PASS_CONCURRENCY }, work));

    // Items the pass stopped before (deadline, shutdown) were stamped but never read; unstamped, the next pass takes them.
    if (claimed.length > 0)
        await db
            .update(items)
            .set({ pageCheckedAt: null })
            .where(
                inArray(
                    items.id,
                    claimed.map((item) => item.id),
                ),
            );

    if (failures.length > 0)
        throw failures[0];

    return result;
}

/**
 * Writes the summary a page gave an item that has none: its description, else its first paragraph when that is missing
 * or site-wide, unless it is that same text.
 *
 * @param db - Database to update.
 * @param item - The claimed item.
 * @param found - What its page gave, or null when it couldn't be read.
 * @returns 1 when a summary was written, else 0.
 */
async function fillSummary(db: Database, item: ClaimedItem, found: PageFindings | null): Promise<number> {
    const blurb =
        found?.description && !(await isSiteText(db, item, found.description, { isDescription: true }))
            ? found.description
            : found?.lead && found.lead !== found.description && !(await isSiteText(db, item, found.lead, { isDescription: false }))
                ? found.lead
                : null;

    if (!blurb)
        return 0;

    // Only while it still has none: the feed's own summary, if it arrived meanwhile, wins.
    const written = await db
        .update(items)
        .set({ summary: blurb })
        .where(and(eq(items.id, item.id), eq(items.summary, '')))
        .returning({ id: items.id });

    return written.length;
}

const BUSY = Symbol('busy');

// A description that only says who wrote it where ("A Blog post by Arm on Hugging Face").
const BYLINE_ONLY = /^An? [\p{L} -]{1,30} by .{1,60} on [^.]{1,40}\.?$/u;

// The site's name before or after the title ("Nature - …", "… | The Verge"). Not a colon after it: that starts a subtitle.
const SITE_NAME_AROUND = [/^[^-–—|:·]{1,30} [-–—|:·] /, / [-–—|·] [^-–—|:·]{1,30}$/];

// Site-wide texts a feed's pages gave (taglines, a paragraph every page opens with), remembered newest last. A site has
// one or two; past this many the oldest is forgotten, so the column stays small.
const SITE_TEXTS_MAX = 5;

/**
 * Whether a page's description or first paragraph is the site's rather than the article's: one the feed remembers, or
 * the same text another of its items already got from its page. A newly found one is remembered on the feed and taken
 * off the items that got it. When it was a description, those items are made due again, so the next pass gives them
 * their page's first paragraph instead; that happens only when it is first found, so an item is read again once at most.
 *
 * @remarks Two pages read at once can both store the text before either is checked: the next item that meets it takes
 * it off them too, without reading them again. Texts are stored newline-joined: a summary never holds a newline.
 * @param db - The database.
 * @param item - The item whose page gave `text`.
 * @param text - The description or paragraph, as it would be stored.
 * @param options - Whether `text` is the page's description.
 * @returns True when `text` must not be stored.
 */
async function isSiteText(db: Database, item: ClaimedItem, text: string, options: { isDescription: boolean }): Promise<boolean> {
    const [feed] = await db.select({ pageTagline: feeds.pageTagline }).from(feeds).where(eq(feeds.id, item.feedId));
    const known = feed?.pageTagline?.split('\n') ?? [];
    const isKnown = known.includes(text);

    if (!isKnown && !(await hasPageCopy(db, item, text)))
        return false;

    await db.transaction(async (tx) => {
        if (!isKnown)
            await tx
                .update(feeds)
                .set({ pageTagline: [...known, text].slice(-SITE_TEXTS_MAX).join('\n') })
                .where(eq(feeds.id, item.feedId));

        await tx
            .update(items)
            .set(options.isDescription && !isKnown ? { summary: '', pageCheckedAt: null } : { summary: '' })
            .where(pageCopies(item, text));
    });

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
    const [copy] = await db
        .select({ id: items.id })
        .from(items)
        .where(and(pageCopies(item, text), ne(items.id, item.id)))
        .limit(1);

    return copy !== undefined;
}

/**
 * The feed's items whose summary is `text` and came from their page. An item read only for its images has a checked
 * page and its feed's own summary, so it counts too: accepted, since its text then really is on another article's page
 * as that page's summary, which is what makes text site-wide.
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
 * that only says who wrote it where, or only repeats the title (alone or with the site's name), is no summary. One that
 * starts with the title is kept whole: the title is often the sentence's subject ("Gemini Titanium is our new model").
 *
 * @param pageHtml - The page, or its start, decoded.
 * @param title - The item's title.
 * @returns The summary, or null when the page gives none.
 */
export function pageBlurb(pageHtml: string, title: string): string | null {
    // GitHub's own sentence says nothing about the repository; what's before it does.
    const text = findPageDescription(pageHtml)?.replace(/ ?Contribute to \S+ development by creating an account on GitHub\.$/, '');

    if (!text || BYLINE_ONLY.test(text) || !withoutTitle(text, title) || SITE_NAME_AROUND.some((site) => !withoutTitle(text.replace(site, ''), title)))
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
 * What an article's page offers: its cleaned description and first paragraph when the item needs a summary, and the
 * alt text of the wanted pictures.
 *
 * @param url - The article's link.
 * @param title - The item's title, which the summary must say more than.
 * @param wanted - The keys of the item's undescribed images ({@link undescribedImageKeys}).
 * @param needsSummary - Whether the item has no summary.
 * @returns What it found, null when the page can't be read, or BUSY when its host had no free slot.
 */
async function readArticlePage(url: string, title: string, wanted: ReadonlySet<string>, needsSummary: boolean): Promise<PageFindings | null | typeof BUSY> {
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

        return {
            description: needsSummary ? pageBlurb(pageHtml, title) : null,
            lead: needsSummary ? pageLead(pageHtml, title) : null,
            imageAlts: wanted.size > 0 ? findImageAlts(pageHtml, wanted) : new Map(),
        };
    } catch {
        // A page that fails (blocked, gone, slow, too odd to read) just leaves the item with its title.
        return null;
    } finally {
        release();
    }
}

/**
 * Stamps up to `limit` items that are due, newest first and at most 10 per feed, in one statement: no summary, or
 * undescribed images in an article published in the last 7 days; a link, never checked, first seen in the last 7 days,
 * in a feed someone follows. Images go by the published date: a new feed's whole back catalogue is first seen at once.
 *
 * @remarks SKIP LOCKED lets a second server claiming at the same time take other items. The partial index
 * items_blurb_due_idx holds only those items with no check yet, a small share of `items`; the condition below repeats
 * its predicate (the bare boolean column, not `= true`) so the planner can use it.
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
    const since = new Date(now.getTime() - BLURB_MAX_AGE_DAYS * DAY_MS);
    // Each feed's newest due items, ranked; FOR UPDATE can't sit next to a window function, so the lock is taken below.
    const ranked = db
        .select({ id: items.id, rank: sql<number>`row_number() over (partition by ${items.feedId} order by ${items.firstSeenAt} desc)`.as('rank') })
        .from(items)
        .where(
            and(
                or(eq(items.summary, ''), and(sql`${items.hasUndescribedImages}`, gt(items.sortAt, since))),
                isNull(items.pageCheckedAt),
                isNotNull(items.url),
                gt(items.firstSeenAt, since),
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

    const rows = await db.update(items).set({ pageCheckedAt: now }).where(inArray(items.id, due)).returning({
        id: items.id,
        feedId: items.feedId,
        url: items.url,
        title: items.title,
        summary: items.summary,
        contentHtml: items.contentHtml,
        hasUndescribedImages: items.hasUndescribedImages,
    });

    return rows.flatMap(({ url, ...row }) => (url ? [{ ...row, url }] : []));
}
