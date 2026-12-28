// Discover's moods with their categories: what the page shows, and the stops its lists of categories are made of.

import type { DiscoverCategory } from '@frontpage/shared';
import { CATALOGUE, MOODS, type MoodId } from '@frontpage/shared/catalogue';

type Mood = (typeof MOODS)[number];

export interface CategoryStop {
    id: string;
    name: string;
    // For the check where the reader follows something.
    feedIds: string[];
}

export interface MoodStops {
    id: MoodId;
    name: string;
    // The mood's color as CSS.
    color: string;
    categories: CategoryStop[];
}

// The moods in their order; a category without a feed is left out, and so is a mood without a category.
export function moodsOf(categories: readonly DiscoverCategory[]): { mood: Mood; categories: DiscoverCategory[] }[] {
    return MOODS.map((mood) => ({ mood, categories: categories.filter((category) => category.mood === mood.id && category.feeds.length > 0) }))
        .filter((entry) => entry.categories.length > 0);
}

export function stopsOf(categories: readonly DiscoverCategory[]): MoodStops[] {
    return moodsOf(categories).map((entry) => ({
        ...stopOf(entry.mood),
        categories: entry.categories.map(({ id, name, feeds }) => ({ id, name, feedIds: feeds.map((feed) => feed.id) })),
    }));
}

// Every stop there can be, for the lists while the answer is on its way: as a rule the answer has them all.
export const EVERY_STOP: MoodStops[] = MOODS.map((mood) => ({
    ...stopOf(mood),
    categories: mood.categories.map((id) => ({ id, name: CATALOGUE.find((category) => category.id === id)?.name ?? '', feedIds: [] })),
}));

function stopOf({ id, name, color }: Mood): Omit<MoodStops, 'categories'> {
    return { id, name, color: `var(--color-field-${color})` };
}
