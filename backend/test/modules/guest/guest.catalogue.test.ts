// The guest catalogue sync: the pure plan (what to add, change and remove) and applying it to an in-memory Postgres (PGlite).

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { CATALOGUE, type GuestCategory } from '@frontpage/shared/catalogue';
import data from '../../../../packages/shared/data/frontpage-sample-feeds.json';
import { feeds, starterFeeds } from '../../../src/db/schema';
import { applyCatalogueSync, planCatalogueSync, type StarterRow } from '../../../src/modules/guest/guest.catalogue';
import { createTestDb } from '../../helpers/test-db';

const feed = (title: string, feedUrl: string) => ({ title, feedUrl, siteUrl: feedUrl, description: '', format: 'rss', rank: 1 });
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

    test('a feed that moved to https or to www. is still the catalogue\'s feed', () => {
        const stored = [
            { id: '1', url: 'https://www.v.test/rss' },
            { id: '2', url: 'https://a.test/rss/' },
            { id: '3', url: 'https://b.test/rss' },
        ];
        const starters: StarterRow[] = [
            { feedId: '1', categoryId: 'tech', title: 'The Verge', position: 0 },
            { feedId: '2', categoryId: 'tech', title: 'Ars', position: 5 },
            { feedId: '3', categoryId: 'news', title: 'BBC', position: 0 },
        ];
        const catalogue = [{ ...SMALL[0]!, feeds: [feed('The Verge', 'http://v.test/rss'), feed('Ars', 'https://a.test/rss')] }, SMALL[1]!];

        // The one row that changes is written under the feed's stored address.
        expect(planCatalogueSync(catalogue, stored, starters)).toEqual({ newFeeds: [], upserts: [{ url: 'https://a.test/rss/', categoryId: 'tech', title: 'Ars', position: 1 }], removals: [] });
    });

    test('a reader\'s own copy at another spelling of the address never takes the catalogue feed\'s place', () => {
        const starter = { id: '3', url: 'https://www.b.test/rss' };
        const copies = [{ id: '7', url: 'http://b.test/rss/' }, { id: '8', url: 'https://b.test/rss' }];
        const starters: StarterRow[] = [{ feedId: '3', categoryId: 'news', title: 'BBC', position: 0 }];

        for (const stored of [[starter, ...copies], [...copies, starter]])
            expect(planCatalogueSync([SMALL[1]!], stored, starters)).toEqual({ newFeeds: [], upserts: [], removals: [] });
    });

    test('a new address in the catalogue is a new feed, even under the old title', () => {
        const plan = planCatalogueSync([SMALL[1]!], [{ id: '3', url: 'https://b.test/old-rss' }], [{ feedId: '3', categoryId: 'news', title: 'BBC', position: 0 }]);

        expect(plan.newFeeds.map((f) => f.url)).toEqual(['https://b.test/rss']);
        expect(plan.removals).toEqual([{ feedId: '3', title: 'BBC' }]);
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

    test('updates a stale starter row and removes one whose feed left the catalogue, keeping that feed', async () => {
        const { db, close } = await createTestDb();

        try {
            const [kept, gone] = await db
                .insert(feeds)
                .values([
                    { url: CATALOGUE[0]!.feeds[0]!.feedUrl, title: 'Old' },
                    { url: 'https://gone.test/rss', title: 'Gone' },
                ])
                .returning();

            await db.insert(starterFeeds).values([
                { feedId: kept!.id, categoryId: 'stale', title: 'Stale', position: 99 },
                { feedId: gone!.id, categoryId: 'stale', title: 'Gone', position: 0 },
            ]);
            await applyCatalogueSync(db, CATALOGUE);

            const rows = await db.select().from(starterFeeds);
            const first = CATALOGUE[0]!;

            expect(rows.find((r) => r.feedId === kept!.id)).toEqual({
                feedId: kept!.id,
                categoryId: first.id,
                title: first.feeds[0]!.title,
                position: 0,
            });
            expect(rows.some((r) => r.feedId === gone!.id)).toBe(false);
            expect((await db.select().from(feeds).where(eq(feeds.id, gone!.id))).length).toBe(1);
        } finally {
            await close();
        }
    });
});

describe('applyCatalogueSync: edge cases', () => {
    test('never seeds an edge-case URL that is not also a catalogue feed', async () => {
        const db = await createTestDb();

        try {
            await applyCatalogueSync(db.db, CATALOGUE);

            const stored = new Set((await db.db.select({ url: feeds.url }).from(feeds)).map((f) => f.url));
            const catalogueUrls = new Set(CATALOGUE.flatMap((category) => category.feeds.map((f) => f.feedUrl)));
            const edgeOnly = data.edgeCases.map((edge) => edge.feedUrl).filter((url) => !catalogueUrls.has(url));

            expect(edgeOnly.length).toBeGreaterThan(0);
            expect(edgeOnly.filter((url) => stored.has(url))).toEqual([]);
        } finally {
            await db.close();
        }
    });
});
