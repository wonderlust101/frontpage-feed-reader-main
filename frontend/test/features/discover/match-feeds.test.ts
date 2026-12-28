// What the field in Add Feed reads as an address and what as a topic, and which of Discover's feeds a topic finds, in order.

import type { GuestFeedSummary } from '@frontpage/shared';
import { CATALOGUE } from '@frontpage/shared/catalogue';
import { describe, expect, test } from 'bun:test';
import { isTopic, looksLikeAddress, matchFeeds } from '../../../src/features/discover/match-feeds';

// The real catalogue, as the API answers it.
const FEEDS = CATALOGUE.flatMap((category) => category.feeds.map(({ title, description }) => feed(title, category.id, description)));

function feed(title: string, categoryId: string, description = '', isFailing = false): GuestFeedSummary {
    return { id: title, title, slug: title, categoryId, siteUrl: null, iconUrl: null, description, isFailing };
}

function titles(feeds: GuestFeedSummary[], text: string, limit = 4) {
    return matchFeeds(feeds, text, limit).map((entry) => entry.title);
}

describe('looksLikeAddress', () => {
    test.each([
        'nytimes.com', 'https://x', 'example.com/feed', 'HTTPS://Example.com/My Feed', ' nngroup.com ', 'www.bbc.co.uk', 'münchen.de', 'nytimes.c', 'https:', 'feed:https://example.com/rss', 'ftp://example',
        'node.js', 'localhost', 'localhost:4000/feed', '127.0.0.1', '192.168.1.20/news', '[::1]:80', 'example.com/my feed', 'www.example.com/a b/c',
    ])('%s is an address', (text) => {
        expect(looksLikeAddress(text)).toBe(true);
    });

    test.each(['cooking', 'node.js tips', 'world news', 'nytimes.', '', 'and/or', 'web 3.0', 'version 2.5', '.net', 'AI: the future', 'localhosts', '9to5mac', 'and/or politics', 'my site.com/feed', 'web 3.0/4.0'])('%s is not', (text) => {
        expect(looksLikeAddress(text)).toBe(false);
    });

    // A whole article pasted by mistake.
    test('answers at once for a very long text', () => {
        const start = performance.now();

        looksLikeAddress(`${'a.'.repeat(100_000)} b`);

        expect(performance.now() - start).toBeLessThan(200);
    });
});

describe('isTopic', () => {
    test('two letters or more that aren’t an address', () => {
        expect(['co', 'cooking', 'node.js tips', '9to5'].map(isTopic)).toEqual([true, true, true, true]);
        expect(['', 'c', ' c ', '?!', 'nytimes.com'].map(isTopic)).toEqual([false, false, false, false, false]);
    });
});

describe('matchFeeds', () => {
    test('a name that starts with the text, then one that contains it, then the category, then the description', () => {
        const feeds = [
            feed('Quanta', 'science', 'Space and math.'),
            feed('Budget Bytes', 'food-cooking'),
            feed('Home Cooking', 'culture'),
            feed('Cooking Light', 'travel'),
            feed('Saveur', 'travel', 'Travel and cooking.'),
        ];

        expect(titles(feeds, 'cooking')).toEqual(['Cooking Light', 'Home Cooking', 'Budget Bytes', 'Saveur']);
    });

    test('the best of a category first, then by name where the catalogue ranks them the same', () => {
        expect(titles(FEEDS, 'cooking')).toEqual(['Bon Appétit', 'Smitten Kitchen', 'RecipeTin Eats', 'Minimalist Baker']);
        expect(titles([feed('B Unlisted', 'science'), feed('A Unlisted', 'science')], 'science')).toEqual(['A Unlisted', 'B Unlisted']);
    });

    test.each([
        ['appetit', 'Bon Appétit'],
        ['APPÉTIT', 'Bon Appétit'],
        ['css tricks', 'CSS-Tricks'],
        ['willisons', 'Simon Willison\'s Weblog'],
        ['food cooking', 'Bon Appétit'],
        ['tech', 'TechCrunch'],
    ])('%s finds %s: accents, capitals and signs don’t matter', (text, title) => {
        expect(titles(FEEDS, text)[0]).toBe(title);
    });

    test('a topic finds its category’s feeds too, once the names are through', () => {
        const technology = CATALOGUE.find((category) => category.id === 'technology')?.feeds.map((entry) => entry.title) ?? [];

        expect(titles(FEEDS, 'tech', FEEDS.length)).toEqual(expect.arrayContaining(technology));
    });

    test('in a category or a description, only from the start of a word', () => {
        const feeds = [feed('One', 'culture', 'Smart writing.'), feed('Two', 'culture', 'Art and artists.')];

        expect(titles(feeds, 'art')).toEqual(['Two']);
        expect(titles(feeds, 'ulture')).toEqual([]);
    });

    test('leaves failing feeds out, and stops at the limit', () => {
        const feeds = [feed('Cook One', 'culture', '', true), feed('Cook Two', 'culture'), feed('Cook Three', 'culture'), feed('Cook Four', 'culture')];

        expect(titles(feeds, 'cook', 2)).toEqual(['Cook Four', 'Cook Three']);
    });

    test('needs two letters, and may find nothing', () => {
        expect(titles(FEEDS, 'c')).toEqual([]);
        expect(titles(FEEDS, '&')).toEqual([]);
        expect(titles(FEEDS, 'kubernetes')).toEqual([]);
    });
});
