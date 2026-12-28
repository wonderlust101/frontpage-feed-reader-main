import { eq, sql } from 'drizzle-orm';
import type { GuestCategory } from '@frontpage/shared/catalogue';
import type { Database } from '../../src/db';
import { feeds, items } from '../../src/db/schema';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The stored feed with this URL, after applyCatalogueSync.
 *
 * @param db - The test's database.
 * @param url - The feed's URL.
 * @returns Its id.
 */
export async function feedIdByUrl(db: Database, url: string): Promise<string> {
    const [row] = await db.select({ id: feeds.id }).from(feeds).where(eq(feeds.url, url));

    return row!.id;
}

/**
 * Inserts an item published `daysAgo` days before `now`.
 *
 * @param db - The test's database.
 * @param feedId - Its feed.
 * @param now - The reference time.
 * @param daysAgo - How old it is.
 * @param title - Its title.
 * @returns Its id.
 */
export async function newGuestItem(db: Database, feedId: string, now: Date, daysAgo: number, title = `Item ${crypto.randomUUID().slice(-4)}`): Promise<string> {
    const id = crypto.randomUUID();
    const publishedAt = new Date(now.getTime() - daysAgo * DAY_MS).toISOString();

    await db.insert(items).values({
        id,
        feedId,
        guid: id,
        url: `https://site.example/${id}`,
        title,
        author: null,
        summary: 'A short excerpt.',
        contentHtml: '<p>The whole article.</p>',
        hasFullContent: true,
        firstSeenAt: sql`${publishedAt}::timestamptz`,
        publishedAt: sql`${publishedAt}::timestamptz`,
        contentHash: 'hash',
    });

    return id;
}

/**
 * A catalogue with feeds in each of the given categories.
 *
 * @param ids - The category slugs.
 * @param perCategory - Feeds per category.
 * @returns The catalogue.
 */
export function catalogueOf(ids: string[], perCategory = 1): GuestCategory[] {
    return ids.map((id) => ({
        id,
        name: id,
        preset: 'x',
        mood: 'get-nerdy',
        feeds: Array.from({ length: perCategory }, (_, n) => ({ title: `${id} ${n}`, feedUrl: `https://${id}${n}.test/rss`, siteUrl: `https://${id}${n}.test`, description: '', format: 'rss', rank: n + 1 })),
    }));
}
