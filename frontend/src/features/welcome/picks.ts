// What a new reader picks on the welcome, as plain data: only what differs from how the feeds start, so a small cookie can
// keep it (picks-cookie.ts). A feed that is changed but missing from today's answer is simply not shown.

import type { DiscoverCategory, DiscoverFeed, DiscoverResponse, DiscoverStory } from '@frontpage/shared';
import { MOODS, type MoodId } from '@frontpage/shared/catalogue';

export interface Picks {
    // In the order they were picked.
    moods: MoodId[];
    // Slugs of the feeds that differ from how they start.
    changed: string[];
    // Ids of the categories turned off as a whole; `changed` still holds what comes back with them.
    off: string[];
}

export const NO_PICKS: Picks = { moods: [], changed: [], off: [] };

const STARTING_FEEDS = 3;

const PREVIEW_STORIES = 3;

export function isFeedOn(picks: Picks, category: DiscoverCategory, feed: DiscoverFeed): boolean {
    return !picks.off.includes(category.id) && startsOn(category, feed) !== picks.changed.includes(feed.slug);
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

// Its feeds' changes stay, so picking the mood again brings them back.
export function toggleMood(picks: Picks, mood: MoodId): Picks {
    return { ...picks, moods: toggled(picks.moods, mood) };
}

// In a category that is off, only this feed comes on, not the ones that were on before.
export function toggleFeed(picks: Picks, category: DiscoverCategory, feed: DiscoverFeed): Picks {
    if (!picks.off.includes(category.id))
        return { ...picks, changed: toggled(picks.changed, feed.slug) };

    const changed = category.feeds.filter((other) => startsOn(category, other) !== (other.slug === feed.slug)).map((other) => other.slug);

    return { ...picks, changed: [...withoutChanges(picks, category), ...changed], off: toggled(picks.off, category.id) };
}

// Off from a check or a dash. On again brings back the feeds that were on, or the starting ones when each was turned off by hand.
export function toggleCategory(picks: Picks, category: DiscoverCategory): Picks {
    if (feedsOn(picks, category).length > 0)
        return { ...picks, off: [...picks.off, category.id] };

    const back = { ...picks, off: picks.off.filter((id) => id !== category.id) };

    return feedsOn(back, category).length > 0 ? back : { ...back, changed: withoutChanges(picks, category) };
}

// Every feed that is on, of every picked mood, in the order the moods are listed and the feeds are ranked.
export function followIds(picks: Picks, discover: DiscoverResponse): string[] {
    const feeds = MOODS.filter((mood) => picks.moods.includes(mood.id)).flatMap((mood) => moodFeeds(picks, discover, mood.id));

    return [...new Set(feeds.map((feed) => feed.id))];
}

// The small front page: the newest story of all, as on the real one, then the last pick's, so every pick shows, then the next newest.
export function previewStories(picks: Picks, discover: DiscoverResponse): DiscoverStory[] {
    const newest = newestFirst(picks.moods.flatMap((mood) => moodFeeds(picks, discover, mood)));
    const first = [newest[0], lastPickStory(picks, discover)].filter((story) => story != null);

    return [...new Set([...first, ...newest])].slice(0, PREVIEW_STORIES);
}

// The newest story of the last picked mood that has one.
export function lastPickStory(picks: Picks, discover: DiscoverResponse): DiscoverStory | null {
    return picks.moods.flatMap((mood) => newestFirst(moodFeeds(picks, discover, mood)).slice(0, 1)).at(-1) ?? null;
}

function startsOn(category: DiscoverCategory, feed: DiscoverFeed): boolean {
    return category.feeds.filter((other) => !other.isBusy).slice(0, STARTING_FEEDS).some((other) => other.slug === feed.slug);
}

function moodFeeds(picks: Picks, discover: DiscoverResponse, mood: MoodId): DiscoverFeed[] {
    return discover.categories.filter((category) => category.mood === mood).flatMap((category) => feedsOn(picks, category));
}

// The front page's own order: by time, then by id, so its top story is the one that led here.
function newestFirst(feeds: DiscoverFeed[]): DiscoverStory[] {
    return feeds.flatMap((feed) => feed.newest).sort((a, b) => ((a.sortAt === b.sortAt ? a.id < b.id : a.sortAt < b.sortAt) ? 1 : -1));
}

function withoutChanges(picks: Picks, category: DiscoverCategory): string[] {
    return picks.changed.filter((slug) => !category.feeds.some((feed) => feed.slug === slug));
}

function toggled<T>(list: T[], entry: T): T[] {
    return list.includes(entry) ? list.filter((other) => other !== entry) : [...list, entry];
}
