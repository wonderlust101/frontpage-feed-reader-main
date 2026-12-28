// Discover's answer for tests: a feed with one story, and a category of them.

import type { DiscoverCategory, DiscoverFeed, DiscoverStory } from '@frontpage/shared';

export const NOW = new Date('2026-12-27T12:00:00.000Z');

export function story(id: string, more: Partial<DiscoverStory> = {}): DiscoverStory {
    return {
        id,
        shortId: `${id}-short`,
        title: `Story ${id}`,
        summary: `What story ${id} is about.`,
        imageUrl: `https://api.example.test/api/images/thumbnail?url=${id}`,
        url: `https://example.test/${id}`,
        sortAt: '2026-12-27T07:00:00.000Z',
        isLinkOnly: false,
        ...more,
    };
}

export function feed(title: string, more: Partial<DiscoverFeed> = {}): DiscoverFeed {
    const slug = title.toLowerCase().replaceAll(' ', '-');
    const featured = story(slug);

    return { id: slug, title, slug, categoryId: 'science', siteUrl: null, iconUrl: null, description: `About ${title}.`, isFailing: false, isBusy: false, featured, newest: [featured], ...more };
}

export function category(id: string, mood: DiscoverCategory['mood'], feeds: DiscoverFeed[], name = id): DiscoverCategory {
    return { id, mood, name, color: 'aqua', feeds };
}
