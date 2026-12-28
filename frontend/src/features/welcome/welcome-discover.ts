// What of Discover's answer the welcome draws; its page sends the browser no more than this.

import type { DiscoverCategory, DiscoverFeed, DiscoverResponse, DiscoverStory } from '@frontpage/shared';

export type WelcomeStory = Pick<DiscoverStory, 'id' | 'title' | 'imageUrl' | 'sortAt'>;

export interface WelcomeFeed extends Pick<DiscoverFeed, 'id' | 'title' | 'slug' | 'iconUrl' | 'isBusy'> {
    newest: WelcomeStory[];
}

export interface WelcomeCategory extends Pick<DiscoverCategory, 'id' | 'mood' | 'name' | 'color'> {
    feeds: WelcomeFeed[];
}

export interface WelcomeDiscover {
    categories: WelcomeCategory[];
}

export function welcomeDiscover({ categories }: DiscoverResponse): WelcomeDiscover {
    return {
        categories: categories.map(({ id, mood, name, color, feeds }) => ({ id, mood, name, color, feeds: feeds.map(welcomeFeed) })),
    };
}

function welcomeFeed({ id, title, slug, iconUrl, isBusy, newest }: DiscoverFeed): WelcomeFeed {
    const stories = newest.map((story) => ({ id: story.id, title: story.title, imageUrl: story.imageUrl, sortAt: story.sortAt }));

    return { id, title, slug, iconUrl, isBusy, newest: stories };
}
