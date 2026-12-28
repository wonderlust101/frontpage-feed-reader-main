// The guest catalogue: categories and feeds a signed-out visitor can try. frontpage-sample-feeds.json is the only copy.

import data from '../data/frontpage-sample-feeds.json';
import type { CategoryColor } from './api';

// `categories` is the only place that ties a category to a mood, in the order Discover shows them.
export const MOODS = [
    { id: 'feed-me', name: 'Feed Me', color: 'coral', categories: ['food-cooking', 'health-wellness'] },
    { id: 'teach-me', name: 'Teach Me Something', color: 'aqua', categories: ['science', 'culture'] },
    { id: 'pretty-things', name: 'Show Me Pretty Things', color: 'rose', categories: ['design', 'travel', 'environment'] },
    { id: 'have-fun', name: 'Let’s Have Fun', color: 'tangerine', categories: ['gaming', 'sports', 'entertainment'] },
    { id: 'catch-me-up', name: 'Catch Me Up', color: 'leaf', categories: ['world-news', 'business', 'finance'] },
    { id: 'get-nerdy', name: 'Let’s Get Nerdy', color: 'lilac', categories: ['programming', 'artificial-intelligence', 'technology'] },
] as const satisfies readonly { id: string; name: string; color: CategoryColor; categories: readonly string[] }[];

export type MoodId = (typeof MOODS)[number]['id'];

export interface GuestFeed {
    title: string;
    feedUrl: string;
    siteUrl: string;
    // The site's official icon, when the one we find there is missing, tiny or hard to recognize.
    iconUrl?: string;
    description: string;
    format: string;
    /** Its place among its category's feeds, 1 the best; the file's order is what guests see. */
    rank: number;
}

export interface GuestCategory {
    id: string;
    name: string;
    preset: string;
    feeds: GuestFeed[];
}

export const CATALOGUE: readonly GuestCategory[] = data.categories;
