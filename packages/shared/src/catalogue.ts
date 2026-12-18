// The guest catalogue: categories and feeds a signed-out visitor can try. frontpage-sample-feeds.json is the only copy.

import data from '../data/frontpage-sample-feeds.json';

export interface GuestFeed {
    title: string;
    feedUrl: string;
    siteUrl: string;
    description: string;
    format: string;
}

export interface GuestCategory {
    id: string;
    name: string;
    preset: string;
    feeds: GuestFeed[];
}

export const CATALOGUE: readonly GuestCategory[] = data.categories;
