// Today's Discover answer in small: two feeds in each of the six moods' 16 categories, and stories where a test wants them.

import type { CategoryColor, DiscoverFeed, DiscoverResponse, DiscoverStory } from '@frontpage/shared';
import { CATALOGUE, MOODS } from '@frontpage/shared/catalogue';

type FeedChange = Partial<Pick<DiscoverFeed, 'title' | 'iconUrl' | 'isBusy' | 'newest'>>;

// `perCategory` feeds each, named "Science 1", "Science 2"…; `changes` by that name.
export function smallDiscover({ perCategory = 5, changes = {} }: { perCategory?: number; changes?: Record<string, FeedChange> } = {}): DiscoverResponse {
    return {
        categories: MOODS.flatMap((mood) =>
            mood.categories.map((id) => {
                const { name } = CATALOGUE.find((category) => category.id === id)!;

                return { id, mood: mood.id, name, color: mood.color as CategoryColor, feeds: Array.from({ length: perCategory }, (_, index) => feed(id, `${name} ${index + 1}`, changes)) };
            })),
    };
}

export function story(id: string, hour: number, imageUrl: string | null = null): DiscoverStory {
    return { id, shortId: id, title: `Story ${id}`, summary: '', imageUrl, url: null, sortAt: `2026-12-27T${String(hour).padStart(2, '0')}:00:00.000Z`, isLinkOnly: false };
}

function feed(categoryId: string, name: string, changes: Record<string, FeedChange>): DiscoverFeed {
    const slug = name.toLowerCase().replaceAll(/[^a-z\d]+/g, '-');

    return { id: `id-of-${slug}`, title: name, slug, categoryId, siteUrl: null, iconUrl: null, description: '', isFailing: false, isBusy: false, featured: null, newest: [], ...changes[name] };
}
