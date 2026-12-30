// The guest catalogue's shape: counts, unique ids and URLs, known colours, and that no edge case leaked into it.

import { describe, expect, test } from 'bun:test';
import data from '../data/frontpage-sample-feeds.json';
import { CATEGORY_COLORS } from '../src/api';
import { CATALOGUE, MOODS } from '../src/catalogue';
import { SLUG_PATTERN, slugify } from '../src/slug';

const feedUrls = CATALOGUE.flatMap((category) => category.feeds.map((feed) => feed.feedUrl));

describe('CATALOGUE', () => {
    test('has 16 categories and 97 feeds', () => {
        expect(CATALOGUE).toHaveLength(16);
        expect(feedUrls).toHaveLength(97);
    });

    test('category ids are unique slugs', () => {
        const ids = CATALOGUE.map((category) => category.id);

        expect(new Set(ids).size).toBe(ids.length);

        for (const id of ids)
            expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    });

    test('feed titles give unique slugs (the guest feed addresses)', () => {
        const slugs = CATALOGUE.flatMap((category) => category.feeds.map((feed) => slugify(feed.title, 'feed')));

        expect(new Set(slugs).size).toBe(97);

        for (const slug of slugs)
            expect(slug).toMatch(SLUG_PATTERN);
    });

    test('feed URLs are unique and https', () => {
        expect(new Set(feedUrls).size).toBe(feedUrls.length);

        for (const url of feedUrls)
            expect(url.startsWith('https://')).toBe(true);
    });

    test('icon URLs are https', () => {
        const iconUrls = CATALOGUE.flatMap((category) => category.feeds.flatMap((feed) => feed.iconUrl ?? []));

        expect(iconUrls.length).toBeGreaterThan(0);

        for (const url of iconUrls)
            expect(url.startsWith('https://')).toBe(true);
    });

    test('presets are known colours and neighbours differ', () => {
        CATALOGUE.forEach((category, i) => {
            // What a followed feed's category is made with (subscriptions.catalogue.ts takes this test's word for it).
            expect(CATEGORY_COLORS).toContain(category.preset as (typeof CATEGORY_COLORS)[number]);
            expect(category.preset).not.toBe('lemon');
            expect(category.preset).not.toBe(CATALOGUE[i + 1]?.preset);
        });
    });

    test('every category is in exactly one mood', () => {
        const inMoods: string[] = MOODS.flatMap((mood) => mood.categories);

        expect(inMoods.sort()).toEqual(CATALOGUE.map((category) => category.id).sort());
    });

    test('ranks run from 1 to the number of feeds in each category', () => {
        for (const category of CATALOGUE)
            expect(category.feeds.map((feed) => feed.rank).sort((a, b) => a - b)).toEqual(category.feeds.map((_, i) => i + 1));
    });

    test('each category leads with its chosen feed', () => {
        const leads = CATALOGUE.map((category) => category.feeds.find((feed) => feed.rank === 1)?.title);

        expect(leads).toEqual([
            'The Verge', 'Google AI', 'NPR', 'Fast Company', 'The Guardian Economics', 'Quanta Magazine', 'Design Milk', 'freeCodeCamp',
            'Eurogamer', 'Deadline', 'Sportsnet', 'Psychology Today', 'Mongabay', 'Atlas Obscura', 'Bon Appétit', 'Open Culture',
        ]);
    });

    test('no edge-case URL is in the catalogue', () => {
        // The duplicate edge case repeats a catalogue feed on purpose, so only the others must stay out.
        for (const edge of data.edgeCases.filter((e) => e.edgeCase !== 'duplicate'))
            expect(feedUrls).not.toContain(edge.feedUrl);
    });
});
