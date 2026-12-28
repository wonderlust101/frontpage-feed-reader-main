import { and, count, desc, eq, gt, sql } from 'drizzle-orm';
import type { CategoryColor, DiscoverResponse, DiscoverStory } from '@frontpage/shared';
import { GUEST_WINDOW_DAYS } from '@frontpage/shared';
import { CATALOGUE, MOODS } from '@frontpage/shared/catalogue';
import type { Database } from '../../db';
import { starterFeeds } from '../feeds/feeds.schema';
import { proxiedLink } from '../images/images.links';
import { items } from '../items/items.schema';
import { listGuestFeeds } from './guest.service';

const DAY_MS = 24 * 60 * 60 * 1000;

/** How many of a feed's newest stories the featured one is picked from. */
const FEATURED_FROM = 6;
const NEWEST_SHOWN = 3;

/** A feed that posts more than this a day, averaged over the days below, is busy. */
const BUSY_PER_DAY = 100;
const BUSY_DAYS = 7;

// Every catalogue category with its mood, in the moods' order.
const CATEGORIES = MOODS.flatMap((mood) => mood.categories.map((id) => ({ ...CATALOGUE.find((category) => category.id === id)!, mood: mood.id })));

// By title, as the guest feed list matches descriptions.
const CATALOGUE_RANKS = new Map(CATALOGUE.flatMap((category) => category.feeds.map((feed) => [feed.title, feed.rank] as const)));

/**
 * What the Discover page and the welcome are drawn from: every catalogue category with its working feeds and their
 * newest stories.
 *
 * @param db - Database to read.
 * @param now - The time the guest window and the busy days are counted back from.
 * @returns The categories in the moods' order, empty ones included, each with its feeds by rank. A failing feed is left
 * out, so the next in rank leads.
 */
export async function getDiscover(db: Database, now = new Date()): Promise<DiscoverResponse> {
    const [guestFeeds, storiesByFeed, busyFeeds] = await Promise.all([listGuestFeeds(db), selectNewestStories(db, now), selectBusyFeeds(db, now)]);
    // A title the catalogue no longer has (edited, not seeded yet) goes last.
    const rankOf = (feed: { title: string }) => CATALOGUE_RANKS.get(feed.title) ?? Number.MAX_SAFE_INTEGER;
    const discoverFeeds = guestFeeds
        .filter((feed) => !feed.isFailing)
        .sort((a, b) => rankOf(a) - rankOf(b))
        .map((feed) => {
            const stories = storiesByFeed.get(feed.id) ?? [];

            return {
                ...feed,
                isBusy: busyFeeds.has(feed.id),
                featured: pickFeatured(stories),
                newest: stories.slice(0, NEWEST_SHOWN).map((story) => ({ ...story, summary: '' })),
            };
        });

    return {
        categories: CATEGORIES.map(({ id, mood, name, preset }) => ({
            id,
            mood,
            name,
            color: preset as CategoryColor,
            feeds: discoverFeeds.filter((feed) => feed.categoryId === id),
        })),
    };
}

/**
 * The story a feed's card shows.
 *
 * @param stories - The feed's newest stories, newest first.
 * @returns The newest with a photo and a summary, else the newest with a summary, else the newest; null without stories.
 */
export function pickFeatured(stories: readonly DiscoverStory[]): DiscoverStory | null {
    return stories.find((story) => story.imageUrl && story.summary) ?? stories.find((story) => story.summary) ?? stories[0] ?? null;
}

/**
 * Each catalogue feed's newest stories in the guest window.
 *
 * @param db - Database to read.
 * @param now - The time the window starts from.
 * @returns At most {@link FEATURED_FROM} stories by feed id, in the front page's order; no entry for a feed without any.
 */
async function selectNewestStories(db: Database, now: Date) {
    const since = new Date(now.getTime() - GUEST_WINDOW_DAYS * DAY_MS);
    const newest = db
        .select({
            id: items.id,
            shortId: items.shortId,
            title: items.title,
            summary: items.summary,
            imageUrl: items.imageUrl,
            url: items.url,
            sortAt: items.sortAt,
            isLinkOnly: items.isLinkOnly,
        })
        .from(items)
        .where(and(eq(items.feedId, starterFeeds.feedId), sql`${items.sortAt} >= ${since.toISOString()}::timestamptz`))
        .orderBy(desc(items.sortAt), desc(items.id))
        .limit(FEATURED_FROM)
        .as('newest');
    const rows = await db
        .select({
            feedId: starterFeeds.feedId,
            id: newest.id,
            shortId: newest.shortId,
            title: newest.title,
            summary: newest.summary,
            imageUrl: newest.imageUrl,
            url: newest.url,
            sortAt: newest.sortAt,
            isLinkOnly: newest.isLinkOnly,
        })
        .from(starterFeeds)
        .crossJoinLateral(newest)
        .orderBy(desc(newest.sortAt), desc(newest.id));
    const byFeed = new Map<string, DiscoverStory[]>();

    for (const { feedId, ...row } of rows) {
        const story = { ...row, imageUrl: proxiedLink('thumbnail', row.imageUrl), sortAt: row.sortAt.toISOString() };

        byFeed.set(feedId, [...byFeed.get(feedId) ?? [], story]);
    }

    return byFeed;
}

/**
 * The catalogue feeds that post more than {@link BUSY_PER_DAY} articles a day.
 *
 * @param db - Database to read.
 * @param now - The time the {@link BUSY_DAYS} days are counted back from.
 * @returns Their ids.
 */
async function selectBusyFeeds(db: Database, now: Date) {
    const since = new Date(now.getTime() - BUSY_DAYS * DAY_MS);
    const rows = await db
        .select({ feedId: items.feedId })
        .from(starterFeeds)
        .innerJoin(items, eq(items.feedId, starterFeeds.feedId))
        .where(sql`${items.sortAt} >= ${since.toISOString()}::timestamptz`)
        .groupBy(items.feedId)
        .having(gt(count(), BUSY_PER_DAY * BUSY_DAYS));

    return new Set(rows.map((row) => row.feedId));
}
