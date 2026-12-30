// The guest list against in-memory Postgres (PGlite): the 30-day window, scopes, the catalogue's titles and paging.

import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test';
import http from 'node:http';
import https from 'node:https';
import { sql } from 'drizzle-orm';
import { GUEST_WINDOW_DAYS } from '@frontpage/shared';
import { CATALOGUE } from '@frontpage/shared/catalogue';
import { applyCatalogueSync } from '../../../src/modules/guest/guest.catalogue';
import { starterFeeds } from '../../../src/modules/feeds/feeds.schema';
import { imageSizes } from '../../../src/modules/images/images.schema';
import { hashSource } from '../../../src/modules/images/images.sizes';
import { subscriptions } from '../../../src/modules/subscriptions/subscriptions.schema';
import { encodeCursor } from '../../../src/modules/items/items.cursor';
import { countGuestItems, getGuestItem, listGuestItems } from '../../../src/modules/guest/guest.service';
import { parseGuestCountsQuery, parseGuestListQuery, parseGuestScopeQuery } from '../../../src/modules/guest/guest.validation';
import { httpErrorFrom, httpErrorThrownBy } from '../../helpers/errors';
import { catalogueOf, feedIdByUrl, newGuestItem } from '../../helpers/guest-seed';
import { newFeed, newUser, SAMPLE_UUID, uniqueSlug } from '../../helpers/factories';
import { createTestDb } from '../../helpers/test-db';

// Two real catalogue slugs, so the category parameter validates.
const [TECH, NEWS] = [CATALOGUE[0]!.id, CATALOGUE[1]!.id];
const NOW = new Date('2026-03-10T12:00:00.000Z');
let testDb: Awaited<ReturnType<typeof createTestDb>>;
let techFeed: string;
let newsFeed: string;
// One item in each feed, so every test has something to list without relying on another test's items.
let techItem: string;
let newsItem: string;

beforeAll(async () => {
    testDb = await createTestDb();
    await applyCatalogueSync(testDb.db, catalogueOf([TECH, NEWS]));
    techFeed = await feedIdByUrl(testDb.db, `https://${TECH}0.test/rss`);
    newsFeed = await feedIdByUrl(testDb.db, `https://${NEWS}0.test/rss`);
    // The feed's own title differs from the catalogue's.
    await testDb.db.execute(sql`update feeds set title = 'Own title' where id = ${techFeed}`);
    techItem = await newGuestItem(testDb.db, techFeed, NOW, 3);
    newsItem = await newGuestItem(testDb.db, newsFeed, NOW, 1);
});

afterAll(async () => {
    await testDb.close();
});

const list = (query: unknown) => listGuestItems(testDb.db, parseGuestListQuery(query), NOW);

describe('listGuestItems', () => {
    test('lists catalogue items newest first, all unread', async () => {
        const page = await list({ limit: '100' });
        const ids = page.items.map((i) => i.id);
        const sortAts = page.items.map((i) => i.sortAt);

        expect(ids.indexOf(newsItem)).toBeLessThan(ids.indexOf(techItem));
        expect(ids.indexOf(newsItem)).toBeGreaterThanOrEqual(0);
        expect([...sortAts].sort().reverse()).toEqual(sortAts);
        expect(page.items.every((i) => !i.isRead)).toBe(true);
    });

    test('a picture opened before comes with its size', async () => {
        const id = await newGuestItem(testDb.db, techFeed, NOW, 4);

        await testDb.db.execute(sql`update items set content_html = '<img src="https://cdn.example/guest.png">' where id = ${id}`);
        await testDb.db.insert(imageSizes).values({ sourceHash: hashSource('https://cdn.example/guest.png'), width: 800, height: 400 });

        expect((await getGuestItem(testDb.db, { id }, { kind: 'all' }, NOW)).item.contentHtml).toMatch(/<img [^>]*width="800" height="400"/);
    });

    test("each article comes with its feed's language, in the list and opened", async () => {
        await testDb.db.execute(sql`update feeds set language = 'fr_CA' where id = ${techFeed}`);

        expect((await list({ feed: techFeed })).items[0]?.feed.language).toBe('fr-CA');
        expect((await getGuestItem(testDb.db, { id: techItem }, { kind: 'all' }, NOW)).item.feed.language).toBe('fr-CA');
    });

    test('filters by category slug', async () => {
        const page = await list({ category: NEWS });

        expect(page.items.length).toBeGreaterThan(0);
        expect(new Set(page.items.map((i) => i.feed.categoryId))).toEqual(new Set([NEWS]));
    });

    test('filters by feed id', async () => {
        const page = await list({ feed: techFeed });

        expect(new Set(page.items.map((i) => i.feed.id))).toEqual(new Set([techFeed]));
        expect(page.hasPictures).toBe(false);
    });

    test('unknown category slug is 404 category_not_found', () => {
        const error = httpErrorThrownBy(() => parseGuestListQuery({ category: 'nope' }));

        expect([error.status, error.code]).toEqual([404, 'category_not_found']);
    });

    test('non-catalogue feed id is 404 feed_not_found', async () => {
        const error = await httpErrorFrom(list({ feed: SAMPLE_UUID }));

        expect([error.status, error.code]).toEqual([404, 'feed_not_found']);
    });

    test('both feed and category is 400', () => {
        const error = httpErrorThrownBy(() => parseGuestListQuery({ feed: SAMPLE_UUID, category: TECH }));

        expect(error.status).toBe(400);
    });

    test('leaves out items older than 30 days', async () => {
        const old = await newGuestItem(testDb.db, techFeed, NOW, GUEST_WINDOW_DAYS + 1);
        const page = await list({ limit: '100' });

        expect(page.items.map((i) => i.id)).not.toContain(old);
    });

    test('uses the catalogue title, not the feed\'s own', async () => {
        const page = await list({ feed: techFeed });

        expect(page.items[0]!.feed.title).toBe(`${TECH} 0`);
    });

    test('pages with a cursor without repeats', async () => {
        for (let n = 0; n < 5; n++)
            await newGuestItem(testDb.db, newsFeed, NOW, 10 + n);

        const seen: string[] = [];
        let cursor: string | undefined;
        let pages = 0;

        do {
            const page = await list({ limit: '2', ...(cursor && { cursor }) });

            seen.push(...page.items.map((i) => i.id));
            cursor = page.nextCursor ?? undefined;
            pages++;
        } while (cursor);

        expect(pages).toBeGreaterThanOrEqual(3);
        expect(new Set(seen).size).toBe(seen.length);
    });

    test('cursor past the window returns an empty last page', async () => {
        await newGuestItem(testDb.db, techFeed, NOW, GUEST_WINDOW_DAYS + 2);

        const farBack = new Date(NOW.getTime() - (GUEST_WINDOW_DAYS + 1) * 24 * 60 * 60 * 1000).toISOString().replace('Z', '000Z');
        const page = await list({ limit: '5', cursor: encodeCursor({ order: 'newest', sortAt: farBack, id: SAMPLE_UUID }) });

        expect(page.items).toEqual([]);
        expect(page.nextCursor).toBeNull();
    });
});

describe('getGuestItem', () => {
    const read = (id: string, query: unknown = {}) => getGuestItem(testDb.db, { id: id }, parseGuestScopeQuery(query), NOW);

    test('returns a catalogue item with content and neighbours', async () => {
        const [oldest, middle, newest] = [
            await newGuestItem(testDb.db, techFeed, NOW, 12),
            await newGuestItem(testDb.db, techFeed, NOW, 11),
            await newGuestItem(testDb.db, techFeed, NOW, 10),
        ];
        const found = await read(middle, { feed: techFeed });

        expect(found.item.contentHtml).toContain('The whole article.');
        expect(found.item.isRead).toBe(false);
        expect(found.item.feed.title).toBe(`${TECH} 0`);
        expect(found.newer?.id).toBe(newest);
        expect(found.older?.id).toBe(oldest);
    });

    test('a link-only catalogue item says so, in the list and in the reader', async () => {
        const id = await newGuestItem(testDb.db, techFeed, NOW, 4);

        await testDb.db.execute(
            sql`update items set content_html = '<a href="https://news.ycombinator.com/item?id=1">Comments</a>', is_link_only = true, discussion_url = 'https://news.ycombinator.com/item?id=1' where id = ${id}`,
        );

        expect((await list({ feed: techFeed })).items.find((item) => item.id === id)).toMatchObject({
            isLinkOnly: true,
            discussionUrl: 'https://news.ycombinator.com/item?id=1',
        });
        expect((await read(id)).item.isLinkOnly).toBe(true);
    });

    test('reads the body from the feed: no article page is fetched', async () => {
        const id = await newGuestItem(testDb.db, techFeed, NOW, 2);

        const downloads = [spyOn(https, 'get'), spyOn(http, 'get')];

        try {
            expect((await read(id)).item.contentHtml).toContain('The whole article.');

            for (const download of downloads)
                expect(download).not.toHaveBeenCalled();
        } finally {
            downloads.forEach((download) => download.mockRestore());
        }
    });

    test('guest item from a non-catalogue feed is 404, even when a reader follows it', async () => {
        const outside = await newFeed(testDb.db);
        const id = await newGuestItem(testDb.db, outside, NOW, 1);

        await testDb.db.insert(subscriptions).values({ slug: uniqueSlug(), userId: await newUser(testDb.db), feedId: outside });

        expect(await httpErrorFrom(read(id))).toMatchObject({ status: 404, code: 'item_not_found' });
    });

    test('a feed scope outside the catalogue is 404 feed_not_found, as for the list', async () => {
        expect(await httpErrorFrom(read(techItem, { feed: SAMPLE_UUID }))).toMatchObject({ status: 404, code: 'feed_not_found' });
    });

    test('item older than 30 days is 404', async () => {
        const id = await newGuestItem(testDb.db, techFeed, NOW, GUEST_WINDOW_DAYS + 1);

        expect(await httpErrorFrom(read(id))).toMatchObject({ status: 404, code: 'item_not_found' });
    });

    test('neighbours follow the category scope', async () => {
        const inTech = await newGuestItem(testDb.db, techFeed, NOW, 20);
        const inNews = await newGuestItem(testDb.db, newsFeed, NOW, 19);
        const inTech2 = await newGuestItem(testDb.db, techFeed, NOW, 18);
        const tech = await read(inTech, { category: TECH });
        const all = await read(inTech, {});
        const outOfScope = await read(inTech, { category: NEWS });

        expect(tech.newer?.id).toBe(inTech2);
        expect(all.newer?.id).toBe(inNews);
        expect(outOfScope.newer).toBeNull();
        expect(outOfScope.older).toBeNull();
    });
});

describe('countGuestItems', () => {
    const COUNTS_NOW = new Date('2026-03-10T12:30:00.000Z');
    const DAY = 24 * 60 * 60 * 1000;
    let countsDb: Awaited<ReturnType<typeof createTestDb>>;
    let firstFeed: string;

    const since = (daysAgo: number) => new Date(COUNTS_NOW.getTime() - daysAgo * DAY).toISOString();
    const counts = (iso: string) => countGuestItems(countsDb.db, parseGuestCountsQuery({ since: iso }, COUNTS_NOW), COUNTS_NOW);

    beforeAll(async () => {
        countsDb = await createTestDb();
        await applyCatalogueSync(countsDb.db, CATALOGUE);
        firstFeed = await feedIdByUrl(countsDb.db, CATALOGUE[0]!.feeds[0]!.feedUrl);
        await newGuestItem(countsDb.db, firstFeed, COUNTS_NOW, 1);
        await newGuestItem(countsDb.db, firstFeed, COUNTS_NOW, 5);
        await newGuestItem(countsDb.db, firstFeed, COUNTS_NOW, GUEST_WINDOW_DAYS + 1);

        // In the window by sort_at, but first seen before it: only an unclamped old `since` would count it as unread.
        const lateSeen = await newGuestItem(countsDb.db, firstFeed, COUNTS_NOW, 2);

        await countsDb.db.execute(sql`update items set first_seen_at = ${since(40)}::timestamptz where id = ${lateSeen}`);
    });

    afterAll(async () => {
        await countsDb.close();
    });

    test('counts items in the window and those first seen since', async () => {
        const result = await counts(since(3));

        expect(result.total).toEqual({ items: 3, unread: 1 });
        expect(result.feeds.find((feed) => feed.feedId === firstFeed)).toMatchObject({ items: 3, unread: 1, categoryId: CATALOGUE[0]!.id });
    });

    test('categories in catalogue order with zeros', async () => {
        const result = await counts(since(3));

        expect(result.categories.map((category) => category.categoryId)).toEqual(CATALOGUE.map((category) => category.id));
        expect(result.categories[0]).toMatchObject({ items: 3, unread: 1 });
        expect(result.categories[1]).toMatchObject({ items: 0, unread: 0 });
        expect(result.feeds).toHaveLength(CATALOGUE.flatMap((category) => category.feeds).length);
    });

    test('skips a starter row in a category the catalogue no longer has', async () => {
        const stray = await newFeed(countsDb.db);

        await countsDb.db.insert(starterFeeds).values({ feedId: stray, categoryId: 'dropped', title: 'Stray', position: 0 });

        const strayItem = await newGuestItem(countsDb.db, stray, COUNTS_NOW, 1);

        try {
            const result = await counts(since(3));

            expect(result.total).toEqual({ items: 3, unread: 1 });
            expect(result.feeds.map((feed) => feed.feedId)).not.toContain(stray);
            expect(result.categories.map((category) => category.categoryId)).not.toContain('dropped');
            expect((await listGuestItems(countsDb.db, parseGuestListQuery({ limit: '100' }), COUNTS_NOW)).items.map((item) => item.feed.id)).not.toContain(stray);
            expect(await httpErrorFrom(listGuestItems(countsDb.db, parseGuestListQuery({ feed: stray }), COUNTS_NOW))).toMatchObject({ status: 404, code: 'feed_not_found' });
            expect(await httpErrorFrom(getGuestItem(countsDb.db, { id: strayItem }, { kind: 'all' }, COUNTS_NOW))).toMatchObject({ status: 404, code: 'item_not_found' });
        } finally {
            await countsDb.db.delete(starterFeeds).where(sql`${starterFeeds.feedId} = ${stray}`);
        }
    });

    test('since is floored to the minute', async () => {
        expect(parseGuestCountsQuery({ since: '2026-03-09T10:37:05Z' }, COUNTS_NOW)).toEqual(parseGuestCountsQuery({ since: '2026-03-09T10:37:59Z' }, COUNTS_NOW));
        expect(parseGuestCountsQuery({ since: '2026-03-09T10:37:42Z' }, COUNTS_NOW).toISOString()).toBe('2026-03-09T10:37:00.000Z');
    });

    test('since is clamped to the current minute and the window start, both floored', () => {
        expect(parseGuestCountsQuery({ since: '9999-01-01T00:00:00Z' }, COUNTS_NOW).toISOString()).toBe('2026-03-10T12:30:00.000Z');
        expect(parseGuestCountsQuery({ since: '2000-01-01T00:00:00Z' }, COUNTS_NOW)).toEqual(parseGuestCountsQuery({ since: since(GUEST_WINDOW_DAYS) }, COUNTS_NOW));
        expect(parseGuestCountsQuery({ since: '2000-01-01T00:00:00Z' }, COUNTS_NOW).toISOString()).toBe('2026-02-08T12:30:00.000Z');
    });

    test('since in the future gives unread 0', async () => {
        expect((await counts(since(-2))).total.unread).toBe(0);
    });

    test('since before the window counts like the window start', async () => {
        const old = await counts(since(GUEST_WINDOW_DAYS + 20));
        const start = await counts(since(GUEST_WINDOW_DAYS));

        expect(old).toEqual(start);
        expect(old.total).toEqual({ items: 3, unread: 2 });
    });

    test('missing or invalid since is 400', () => {
        for (const query of [{}, { since: '' }, { since: 'yesterday' }, { since: '2026-03-09' }, { since: ['2026-03-09T10:00:00Z', '2026-03-09T11:00:00Z'] }]) {
            const error = httpErrorThrownBy(() => parseGuestCountsQuery(query, COUNTS_NOW));

            expect([error.status, error.code]).toEqual([400, 'bad_request']);
        }
    });
});

describe('parseGuestListQuery', () => {
    test('a bad limit, order or cursor is 400 bad_request', () => {
        const otherOrder = encodeCursor({ order: 'oldest', sortAt: '2026-03-01T10:00:00.000000Z', id: SAMPLE_UUID });

        for (const query of [{ limit: '0' }, { limit: '101' }, { limit: '1.5' }, { limit: 'ten' }, { order: 'random' }, { cursor: 'nope' }, { cursor: otherOrder }]) {
            const error = httpErrorThrownBy(() => parseGuestListQuery(query));

            expect([error.status, error.code]).toEqual([400, 'bad_request']);
        }
    });

    test('a 400 wins over a 404 in the same request', () => {
        expect(httpErrorThrownBy(() => parseGuestListQuery({ category: 'nope', limit: '0' })).status).toBe(400);
    });

    test('defaults to the whole catalogue, newest first, 30 a page; accepts the 100 maximum', () => {
        expect(parseGuestListQuery({})).toEqual({ scope: { kind: 'all' }, order: 'newest', limit: 30, cursor: null });
        expect(parseGuestListQuery({ limit: '100' }).limit).toBe(100);
    });
});

describe('listGuestItems: order and shape', () => {
    test('oldest first is the newest-first list reversed', async () => {
        const newest = await list({ limit: '100' });
        const oldest = await list({ limit: '100', order: 'oldest' });

        expect(newest.nextCursor).toBeNull();
        expect(oldest.items.map((i) => i.id)).toEqual(newest.items.map((i) => i.id).reverse());
    });

    test('items carry firstSeenAt and the catalogue slug as categoryId', async () => {
        const id = await newGuestItem(testDb.db, techFeed, NOW, 4);
        const item = (await list({ feed: techFeed, limit: '100' })).items.find((i) => i.id === id)!;

        expect(item.firstSeenAt).toBe(new Date(NOW.getTime() - 4 * 24 * 60 * 60 * 1000).toISOString());
        expect(item.feed.categoryId).toBe(TECH);
    });
});

// C1: no per-feed cap, so a feed's count is exactly the rows a guest can page through.
describe('counts match the list', () => {
    let capDb: Awaited<ReturnType<typeof createTestDb>>;
    let feedId: string;

    beforeAll(async () => {
        capDb = await createTestDb();
        await applyCatalogueSync(capDb.db, catalogueOf([TECH]));
        feedId = await feedIdByUrl(capDb.db, `https://${TECH}0.test/rss`);

        for (let n = 0; n < 55; n++)
            await newGuestItem(capDb.db, feedId, NOW, (n % 29) + 0.5);

        await newGuestItem(capDb.db, feedId, NOW, GUEST_WINDOW_DAYS + 1);
    });

    afterAll(async () => {
        await capDb.close();
    });

    test('a feed with 55 items in the window lists 55 over pages, and counts 55', async () => {
        const ids: string[] = [];
        let cursor: string | undefined;

        do {
            const page = await listGuestItems(capDb.db, parseGuestListQuery({ feed: feedId, limit: '20', ...(cursor && { cursor }) }), NOW);

            ids.push(...page.items.map((i) => i.id));
            cursor = page.nextCursor ?? undefined;
        } while (cursor);

        const counts = await countGuestItems(capDb.db, parseGuestCountsQuery({ since: NOW.toISOString() }, NOW), NOW);

        expect(new Set(ids).size).toBe(55);
        expect(counts.feeds).toEqual([{ feedId, categoryId: TECH, items: 55, unread: 0 }]);
        expect(counts.total.items).toBe(ids.length);
    });
});
