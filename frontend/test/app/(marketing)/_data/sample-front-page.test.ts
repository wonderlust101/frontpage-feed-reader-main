// The landing's made-up articles and what the live line says for each sample view.

import { describe, expect, test } from 'bun:test';
import { SAMPLE_ARTICLE_IDS, SAMPLE_VIEWS, sampleArticles, sampleRowTime, toSummary, viewSummary } from '../../../../src/app/(marketing)/_data/sample-front-page';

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

describe('viewSummary', () => {
    test('names the view, its unread count and its sources, each once', () => {
        expect(SAMPLE_VIEWS.map(viewSummary)).toEqual([
            'All Items: 2 unread, from Sunday Skillet and Half Time.',
            'Football: 2 unread, from Half Time and Tap-In and Tea.',
            'News: 2 unread, from Nearby Ledger.',
        ]);
    });
});
