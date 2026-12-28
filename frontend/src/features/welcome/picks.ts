// What a new reader picks on the welcome, as plain data a small cookie can keep (picks-cookie.ts). It holds what the reader chose,
// not what differs from the start: which feeds start on can change between two visits, and a choice must not change with it.

import { slugify } from '@frontpage/shared';
import { CATALOGUE, type MoodId } from '@frontpage/shared/catalogue';
import type { WelcomeCategory, WelcomeDiscover, WelcomeFeed, WelcomeStory } from './welcome-discover';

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

export function isFeedOn(picks: Picks, category: WelcomeCategory, feed: WelcomeFeed): boolean {
    if (picks.off.includes(category.id))
        return false;

    return picks.on.includes(feed.slug) || (startsOn(category, feed) && !picks.out.includes(feed.slug));
}

export function feedsOn(picks: Picks, category: WelcomeCategory): WelcomeFeed[] {
    return category.feeds.filter((feed) => isFeedOn(picks, category, feed));
}

// What the category's box shows: a check for 'all', a dash for 'some'.
export function categoryState(picks: Picks, category: WelcomeCategory): 'all' | 'some' | 'none' {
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
export function toggleFeed(picks: Picks, category: WelcomeCategory, feed: WelcomeFeed): Picks {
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
export function toggleCategory(picks: Picks, category: WelcomeCategory): Picks {
    if (feedsOn(picks, category).length > 0)
        return { ...picks, off: [...picks.off, category.id] };

    const back = { ...picks, off: picks.off.filter((id) => id !== category.id) };

    return feedsOn(back, category).length > 0 ? back : withoutChoices(back, everySlug(category));
}

// Every feed that is on, of every picked mood, in the answer's order: as the moods and their categories are listed, then by rank.
export function followIds(picks: Picks, discover: WelcomeDiscover): string[] {
    return feedsOfMoods(picks, discover, picks.moods).map((feed) => feed.id);
}

// The small front page: the last pick's story leads, so every pick shows, then the pick's before it and so on, then the newest.
// No feed has two while another has one to show.
export function previewStories(picks: Picks, discover: WelcomeDiscover): WelcomeStory[] {
    const feeds = feedsOfMoods(picks, discover, picks.moods);
    const ofPicks = picks.moods.toReversed().flatMap((mood) => moodStory(picks, discover, mood) ?? []);
    const ofFeeds = newestFirst(feeds.flatMap((feed) => newestFirst(feed.newest).slice(0, 1)));

    return [...new Set([...ofPicks, ...ofFeeds, ...newestFirst(feeds.flatMap((feed) => feed.newest))])].slice(0, PREVIEW_STORIES);
}

function startsOn(category: WelcomeCategory, feed: WelcomeFeed): boolean {
    return category.feeds.filter((other) => !other.isBusy).slice(0, STARTING_FEEDS).some((other) => other.slug === feed.slug);
}

function feedsOfMoods(picks: Picks, discover: WelcomeDiscover, moods: MoodId[]): WelcomeFeed[] {
    return discover.categories.filter((category) => moods.includes(category.mood)).flatMap((category) => feedsOn(picks, category));
}

// The newest of the mood's first category that has one: Feed Me leads with food, not with the latest on health.
function moodStory(picks: Picks, discover: WelcomeDiscover, mood: MoodId): WelcomeStory | undefined {
    return discover.categories
        .filter((category) => category.mood === mood)
        .map((category) => newestFirst(feedsOn(picks, category).flatMap((feed) => feed.newest))[0])
        .find((story) => story !== undefined);
}

// The front page's own order: by time, then by id.
function newestFirst(stories: WelcomeStory[]): WelcomeStory[] {
    return stories.toSorted((a, b) => ((a.sortAt === b.sortAt ? a.id < b.id : a.sortAt < b.sortAt) ? 1 : -1));
}

// Today's too: the design system's sample feeds aren't in the catalogue.
function everySlug(category: WelcomeCategory): string[] {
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
