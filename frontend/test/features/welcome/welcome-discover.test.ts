// What of Discover's answer the welcome's page sends to the browser.

import { describe, expect, test } from 'bun:test';
import { welcomeDiscover } from '../../../src/features/welcome/welcome-discover';
import { smallDiscover, story } from '../../helpers/small-discover';

describe('welcomeDiscover', () => {
    test('keeps every category, feed and story, with only what the welcome draws', () => {
        const all = smallDiscover();

        all.categories[0]!.feeds[0]!.newest.push(story('one', 9));

        const [category] = welcomeDiscover(all).categories;

        const ids = (categories: { feeds: { id: string }[] }[]) => categories.map((each) => each.feeds.map((feed) => feed.id));

        expect(ids(welcomeDiscover(all).categories)).toEqual(ids(all.categories));
        expect(Object.keys(category!)).toEqual(['id', 'mood', 'name', 'color', 'feeds']);
        expect(Object.keys(category!.feeds[0]!)).toEqual(['id', 'title', 'slug', 'iconUrl', 'isBusy', 'newest']);
        expect(Object.keys(category!.feeds[0]!.newest[0]!)).toEqual(['id', 'title', 'imageUrl', 'sortAt']);
    });
});
