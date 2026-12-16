import { and, eq, exists, gt, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { Database } from '../../db';
import { env } from '../../config/env';
import { SUMMARY_MAX, decodeFeed, excerpt, fetchFeed, findPageDescription } from '../../lib/feed';
import { items } from '../items/items.schema';
import { hostLimiter } from './feeds.fetch';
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

interface ClaimedItem {
    id: string;
    url: string;
}

export const BLURBS_PER_PASS = 30;
export const BLURB_PASS_CONCURRENCY = 3;
// Only recent articles: a new feed's back catalogue isn't worth a page fetch each.
export const BLURB_MAX_AGE_DAYS = 7;
// A page's <head>, where its description lives, nearly always fits; heavy pages (YouTube) need more than 64 KB.
export const PAGE_READ_BYTES = 256 * 1024;

const DAY_MS = 24 * 60 * 60 * 1000;
const PAGE_TIMEOUT_MS = 8_000;
// A busy host gives its slot back quickly; the item is then left for the next pass instead.
const HOST_WAIT_MS = 2_000;

/**
 * Gives recent items whose feed sent no usable summary (Hacker News, Hugging Face) the description their article's page
 * gives for link previews, up to 30 items a pass, 3 at a time.
 *
 * @remarks Claimed items are stamped first, so each page is read once (a crash or a failed page is never retried); an
 * item whose host was busy is unstamped for the next pass. The summary is only written while the item still has none,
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
                const blurb = await readBlurb(item.url);

                if (blurb === BUSY) {
                    await db.update(items).set({ pageCheckedAt: null }).where(eq(items.id, item.id));
                    continue;
                }

                result.checked++;

                if (blurb) {
                    await db.update(items).set({ summary: blurb }).where(and(eq(items.id, item.id), eq(items.summary, '')));
                    result.filled++;
                }
            } catch (err) {
                failures.push(err);
            }
        }
    }

    await Promise.all(Array.from({ length: BLURB_PASS_CONCURRENCY }, work));

    if (failures.length > 0)
        throw failures[0];

    return result;
}

const BUSY = Symbol('busy');

/**
 * The cleaned description of an article's page.
 *
 * @param url - The article's link.
 * @returns The description as an excerpt, null when the page gives none or can't be read, or BUSY when its host had no
 * free slot.
 */
async function readBlurb(url: string): Promise<string | null | typeof BUSY> {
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

        const description = findPageDescription(decodeFeed(page.bytes, page.contentType));

        return description ? excerpt(description, SUMMARY_MAX) || null : null;
    } catch {
        // A page that fails (blocked, gone, slow, too odd to read) just leaves the item with its title.
        return null;
    } finally {
        release();
    }
}

/**
 * Stamps up to `limit` items that are due, newest first, in one statement: no summary, a link, never checked, first
 * seen in the last 7 days, in a feed someone follows.
 *
 * @remarks SKIP LOCKED lets a second server claiming at the same time take other items. The partial index
 * items_blurb_due_idx holds only the items waiting, so the lookup stays small however big `items` grows.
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
    const due = db
        .select({ id: items.id })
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
        .orderBy(sql`${items.firstSeenAt} desc`)
        .limit(limit)
        .for('update', { skipLocked: true });

    const rows = await db.update(items).set({ pageCheckedAt: now }).where(inArray(items.id, due)).returning({ id: items.id, url: items.url });

    return rows.flatMap((row) => (row.url ? [{ id: row.id, url: row.url }] : []));
}
