// The guest catalogue: categories and feeds a signed-out visitor can try. frontpage-sample-feeds.json is the only copy.

import data from '../data/frontpage-sample-feeds.json';
import type { CategoryColor } from './api';

export const MOODS = [
    { id: 'feed-me', name: 'Feed Me', color: 'coral' },
    { id: 'teach-me', name: 'Teach Me Something', color: 'aqua' },
    { id: 'pretty-things', name: 'Show Me Pretty Things', color: 'rose' },
    { id: 'have-fun', name: 'Let’s Have Fun', color: 'tangerine' },
    { id: 'catch-me-up', name: 'Catch Me Up', color: 'leaf' },
    { id: 'get-nerdy', name: 'Let’s Get Nerdy', color: 'lilac' },
] as const satisfies readonly { id: string; name: string; color: CategoryColor }[];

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
    mood: MoodId;
    feeds: GuestFeed[];
}

interface StoredCategory extends Omit<GuestCategory, 'mood'> { mood: string }

// Typed before the cast, so a missing field fails the typecheck; only `mood` is left to test/catalogue.test.ts.
const storedCategories: readonly StoredCategory[] = data.categories;

export const CATALOGUE = storedCategories as readonly GuestCategory[];
