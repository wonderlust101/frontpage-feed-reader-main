// What a new reader picks on the welcome, as plain data a small cookie can keep (picks-cookie.ts). It holds what the reader chose,
// not what differs from the start: which feeds start on can change between two visits, and a choice must not change with it.

import { slugify, type DiscoverCategory, type DiscoverFeed, type DiscoverResponse, type DiscoverStory } from '@frontpage/shared';
import { CATALOGUE, type MoodId } from '@frontpage/shared/catalogue';

export interface Picks {
    // In the order they were picked.
    moods: MoodId[];
    // Slugs of the feeds the reader turned on, and of those they turned off. A feed in neither is as it starts.
    on: string[];
    out: string[];
    // Ids of the categories turned off as a whole; `on` and `out` still hold what comes back with them.
    off: string[];
}

export const NO_PICKS: Picks = { moods: [], on: [], out: [], off: [] };

// Every feed's slug by category, as the API makes them (guest.service.ts), also of those that fail and so miss today's answer.
export const CATEGORY_SLUGS: ReadonlyMap<string, string[]> = new Map(CATALOGUE.map(({ id, feeds }) => [id, feeds.map((feed) => slugify(feed.title, 'feed'))]));

const STARTING_FEEDS = 3;

const PREVIEW_STORIES = 3;

export function isFeedOn(picks: Picks, category: DiscoverCategory, feed: DiscoverFeed): boolean {
    if (picks.off.includes(category.id))
        return false;

    return picks.on.includes(feed.slug) || (startsOn(category, feed) && !picks.out.includes(feed.slug));
}

export function feedsOn(picks: Picks, category: DiscoverCategory): DiscoverFeed[] {
    return category.feeds.filter((feed) => isFeedOn(picks, category, feed));
}

// What the category's box shows: a check for 'all', a dash for 'some'.
export function categoryState(picks: Picks, category: DiscoverCategory): 'all' | 'some' | 'none' {
    const count = feedsOn(picks, category).length;

    if (count === 0)
        return 'none';

    return count === category.feeds.length ? 'all' : 'some';
}

// What was chosen in it stays, so picking the mood again brings it back.
export function toggleMood(picks: Picks, mood: MoodId): Picks {
    return { ...picks, moods: toggled(picks.moods, mood) };
}

// In a category that is off, only this feed comes on: not the ones that were on before, nor later one that is failing today.
export function toggleFeed(picks: Picks, category: DiscoverCategory, feed: DiscoverFeed): Picks {
    if (picks.off.includes(category.id)) {
        const slugs = everySlug(category);
        const rest = withoutChoices(picks, slugs);
        const allOut = { ...rest, out: [...rest.out, ...slugs], off: toggled(picks.off, category.id) };

        return toggleFeed(allOut, category, feed);
    }

    const rest = withoutChoices(picks, [feed.slug]);
    const turnsOn = !isFeedOn(picks, category, feed);

    // Back to how it starts: nothing to keep.
    if (turnsOn === startsOn(category, feed))
        return rest;

    return turnsOn ? { ...rest, on: [...rest.on, feed.slug] } : { ...rest, out: [...rest.out, feed.slug] };
}

// Off from a check or a dash. On again brings back the feeds that were on, or the starting ones when each was turned off by hand.
export function toggleCategory(picks: Picks, category: DiscoverCategory): Picks {
    if (feedsOn(picks, category).length > 0)
        return { ...picks, off: [...picks.off, category.id] };

    const back = { ...picks, off: picks.off.filter((id) => id !== category.id) };

    return feedsOn(back, category).length > 0 ? back : withoutChoices(back, everySlug(category));
}

// Every feed that is on, of every picked mood, in the answer's order: as the moods and their categories are listed, then by rank.
export function followIds(picks: Picks, discover: DiscoverResponse): string[] {
    return feedsOfMoods(picks, discover, picks.moods).map((feed) => feed.id);
}

// The small front page: the newest story of all, as on the real one, then the last pick's, so every pick shows, then the next newest.
export function previewStories(picks: Picks, discover: DiscoverResponse): DiscoverStory[] {
    const newest = newestFirst(feedsOfMoods(picks, discover, picks.moods));
    const first = [newest[0], lastPickStory(picks, discover)].filter((story) => story != null);

    return [...new Set([...first, ...newest])].slice(0, PREVIEW_STORIES);
}

// The newest story of the last picked mood that has one.
export function lastPickStory(picks: Picks, discover: DiscoverResponse): DiscoverStory | null {
    return picks.moods.flatMap((mood) => newestFirst(feedsOfMoods(picks, discover, [mood])).slice(0, 1)).at(-1) ?? null;
}

function startsOn(category: DiscoverCategory, feed: DiscoverFeed): boolean {
    return category.feeds.filter((other) => !other.isBusy).slice(0, STARTING_FEEDS).some((other) => other.slug === feed.slug);
}

function feedsOfMoods(picks: Picks, discover: DiscoverResponse, moods: MoodId[]): DiscoverFeed[] {
    return discover.categories.filter((category) => moods.includes(category.mood)).flatMap((category) => feedsOn(picks, category));
}

// The front page's own order: by time, then by id, so its top story is the one that led here.
function newestFirst(feeds: DiscoverFeed[]): DiscoverStory[] {
    return feeds.flatMap((feed) => feed.newest).sort((a, b) => ((a.sortAt === b.sortAt ? a.id < b.id : a.sortAt < b.sortAt) ? 1 : -1));
}

// Today's too: the design system's sample feeds aren't in the catalogue.
function everySlug(category: DiscoverCategory): string[] {
    return [...new Set([...(CATEGORY_SLUGS.get(category.id) ?? []), ...category.feeds.map((feed) => feed.slug)])];
}

// These feeds back to how they start.
function withoutChoices(picks: Picks, slugs: string[]): Picks {
    const isOther = (slug: string) => !slugs.includes(slug);

    return { ...picks, on: picks.on.filter(isOther), out: picks.out.filter(isOther) };
}

function toggled<T>(list: T[], entry: T): T[] {
    return list.includes(entry) ? list.filter((other) => other !== entry) : [...list, entry];
}
