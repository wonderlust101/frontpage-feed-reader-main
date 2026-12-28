// The landing's made-up articles and what the live line says for each sample view.

import { describe, expect, test } from 'bun:test';
import { SAMPLE_ARTICLE_IDS, SAMPLE_CATEGORY_ROWS, SAMPLE_VIEWS, sampleArticles, sampleRowTime, toSummary, viewSummary } from '../../../../src/app/(marketing)/_data/sample-front-page';

const ALL = sampleArticles(SAMPLE_ARTICLE_IDS);

describe('sample articles', () => {
    test('come back in the order asked for', () => {
        expect(sampleArticles(['library', 'stock']).map((article) => article.title)).toEqual([
            'The library that took twelve years to open',
            'Why your stock tastes flat, and the one-hour fix',
        ]);
    });

    test('are each written once', () => {
        expect(new Set(ALL.map((article) => article.title)).size).toBe(ALL.length);
        expect(new Set(ALL.map((article) => article.id)).size).toBe(ALL.length);
    });

    test('keep to the landing copy rule: no em dashes', () => {
        expect(ALL.filter((article) => `${article.title} ${article.summary}`.includes('—'))).toEqual([]);
    });

    test('say their time the way the app does', () => {
        const labels = ALL.map((article) => sampleRowTime(article).label);

        expect(labels.filter((label) => !/^\d+( min|h) ago$/.test(label))).toEqual([]);
    });

    test('become the item a shipped row draws', () => {
        const [stock] = sampleArticles(['stock']);

        expect(toSummary(stock!)).toMatchObject({
            id: 'sample-stock',
            title: 'Why your stock tastes flat, and the one-hour fix',
            feed: { title: 'Sunday Skillet', health: 'active' },
            imageUrl: null,
            isRead: false,
        });
    });
});

describe('sample views', () => {
    const minutes = (time: string) => parseInt(time) * (time.includes('h') ? 60 : 1);

    test('list their stories newest first, as many as the tallest screen shows', () => {
        for (const view of SAMPLE_VIEWS) {
            const ages = view.articles.map((article) => minutes(article.time));

            expect(ages).toHaveLength(6);
            expect(ages).toEqual(ages.toSorted((a, b) => a - b));
        }
    });

    test('count as many unread as the sidebar does, and All Items is the sum of the categories', () => {
        const inSidebar = Object.fromEntries(SAMPLE_CATEGORY_ROWS.map((row) => [row.name, row.unread]));
        const { 'Front Page': all, ...categories } = inSidebar;

        expect(SAMPLE_VIEWS.filter((view) => view.unread !== inSidebar[view.name])).toEqual([]);
        expect(all).toBe(Object.values(categories).reduce((sum, count) => sum + count, 0));
    });

    test('open on a story from the first tab after All Items, whose feed the note below them jokes about', () => {
        expect(SAMPLE_VIEWS.map((view) => view.name)).toEqual(['Front Page', 'Cooking', 'Football']);
        expect(SAMPLE_VIEWS[0]!.articles[0]).toEqual(SAMPLE_VIEWS[1]!.articles[0]!);
        expect(SAMPLE_VIEWS[1]!.articles[0]!.source).toBe('Sunday Skillet');
    });

    test('agree on which stories are unread', () => {
        const unreadIn = (key: string) => {
            const { articles, unread } = SAMPLE_VIEWS.find((view) => view.key === key)!;

            return articles.slice(0, unread).map((article) => article.id);
        };
        const alsoIn = (key: string) => unreadIn('all').filter((id) => SAMPLE_VIEWS.find((view) => view.key === key)!.articles.some((article) => article.id === id));

        expect(alsoIn('cooking')).toEqual(unreadIn('cooking'));
        expect(alsoIn('football')).toEqual(unreadIn('football'));
    });
});

describe('viewSummary', () => {
    test('names the view, its unread count and where its unread stories come from', () => {
        expect(SAMPLE_VIEWS.map(viewSummary)).toEqual([
            'Front Page: 7 unread, from Sunday Skillet, Half Time, Nearby Ledger, Tap-In and Tea and Cranky Loaf.',
            'Cooking: 2 unread, from Sunday Skillet and Cranky Loaf.',
            'Football: 2 unread, from Half Time and Tap-In and Tea.',
        ]);
    });
});
