// The guest catalogue sync: the pure plan (what to add, change and remove) and applying it to an in-memory Postgres (PGlite).

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { CATALOGUE, type GuestCategory } from '@frontpage/shared/catalogue';
import { feeds, starterFeeds } from '../../../src/db/schema';
import { applyCatalogueSync, planCatalogueSync, type StarterRow } from '../../../src/modules/guest/guest.catalogue';
import { createTestDb } from '../../helpers/test-db';

const feed = (title: string, feedUrl: string) => ({ title, feedUrl, siteUrl: feedUrl, description: '', format: 'rss' });
const SMALL: GuestCategory[] = [
    { id: 'tech', name: 'Tech', preset: 'x', feeds: [feed('The Verge', 'https://v.test/rss'), feed('Ars', 'https://a.test/rss')] },
    { id: 'news', name: 'News', preset: 'x', feeds: [feed('BBC', 'https://b.test/rss')] },
];

describe('planCatalogueSync', () => {
    test('adds every catalogue feed on an empty database', () => {
        const plan = planCatalogueSync(CATALOGUE, [], []);

        expect(plan.newFeeds).toHaveLength(97);
        expect(plan.upserts).toHaveLength(97);
        expect(plan.removals).toHaveLength(0);
    });

    test('second run with unchanged data plans nothing', () => {
        const stored = [
            { id: '1', url: 'https://v.test/rss' },
            { id: '2', url: 'https://a.test/rss' },
            { id: '3', url: 'https://b.test/rss' },
        ];
        const starters: StarterRow[] = [
            { feedId: '1', categoryId: 'tech', title: 'The Verge', position: 0 },
            { feedId: '2', categoryId: 'tech', title: 'Ars', position: 1 },
            { feedId: '3', categoryId: 'news', title: 'BBC', position: 0 },
        ];

        expect(planCatalogueSync(SMALL, stored, starters)).toEqual({ newFeeds: [], upserts: [], removals: [] });
    });

    test('reuses an existing feed by URL', () => {
        const plan = planCatalogueSync(SMALL, [{ id: '1', url: 'https://v.test/rss' }], []);

        expect(plan.newFeeds.map((f) => f.url)).toEqual(['https://a.test/rss', 'https://b.test/rss']);
        expect(plan.upserts).toHaveLength(3);
    });

    test('moves a feed to its new category and position', () => {
        const stored = [{ id: '1', url: 'https://v.test/rss' }];
        const starters: StarterRow[] = [{ feedId: '1', categoryId: 'news', title: 'The Verge', position: 5 }];
        const plan = planCatalogueSync([SMALL[0]!], stored, starters);

        expect(plan.upserts).toContainEqual({ url: 'https://v.test/rss', categoryId: 'tech', title: 'The Verge', position: 0 });
    });

    test('removes a starter row whose feed left the catalogue, never the feed', () => {
        const stored = [{ id: '9', url: 'https://gone.test/rss' }];
        const plan = planCatalogueSync([], stored, [{ feedId: '9', categoryId: 'tech', title: 'Gone', position: 0 }]);

        expect(plan.removals).toEqual([{ feedId: '9', title: 'Gone' }]);
        expect(plan.newFeeds).toEqual([]);
    });
});

describe('applyCatalogueSync', () => {
    let testDb: Awaited<ReturnType<typeof createTestDb>>;

    beforeAll(async () => {
        testDb = await createTestDb();
    });

    afterAll(() => testDb.close());

    test('two applies leave 97 feeds and 97 starter rows, and the second plans nothing', async () => {
        await applyCatalogueSync(testDb.db, CATALOGUE);

        const second = await applyCatalogueSync(testDb.db, CATALOGUE);

        expect(await testDb.db.select().from(feeds)).toHaveLength(97);
        expect(await testDb.db.select().from(starterFeeds)).toHaveLength(97);
        expect(second).toEqual({ newFeeds: [], upserts: [], removals: [] });
    });
});
