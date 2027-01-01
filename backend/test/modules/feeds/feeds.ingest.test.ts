// ingestFeed against an in-memory Postgres (PGlite) and the local fake feed server: storing feeds and items,
// deduplicating re-fetches, fetch bookkeeping, redirects and merges, and the number of queries a fetch costs.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, setSystemTime, spyOn, test } from 'bun:test';
import { SHORT_ID_PATTERN } from '@frontpage/shared';
import { desc, eq, sql } from 'drizzle-orm';
import { bookmarks, feeds, itemReadStates, items, starterFeeds, subscriptions } from '../../../src/db/schema';
import { databaseNow } from '../../../src/db/time';
import { HttpError } from '../../../src/errors';
import { ingestFeed } from '../../../src/modules/feeds/feeds.ingest';
import { markAllRead } from '../../../src/modules/items/items.read-state';
import { getItem } from '../../../src/modules/items/items.service';
import * as feedsFetch from '../../../src/modules/feeds/feeds.fetch';
import * as feedsMerge from '../../../src/modules/feeds/feeds.merge';
import * as shortIds from '../../../src/lib/short-id';
import { ETAG, LAST_MODIFIED, startFeedServer } from '../../helpers/feed-server';
import { readFixture } from '../../helpers/fixtures';
import { createTestDb } from '../../helpers/test-db';
import { httpErrorFrom } from '../../helpers/errors';
import { recordOutput } from '../../helpers/output';
import { newUser, uniqueSlug } from '../../helpers/factories';

interface TestItem { guid: string | null; title: string; date?: string; content?: string; link?: string }

const T1 = new Date('2026-01-01T10:00:00.000Z');
const T2 = new Date('2026-01-02T10:00:00.000Z');
const T3 = new Date('2026-01-03T10:00:00.000Z');

const POST_A: TestItem = { guid: 'a', title: 'Post A', date: 'Mon, 01 Dec 2025 09:00:00 GMT' };
const POST_B: TestItem = { guid: 'b', title: 'Post B', date: 'Tue, 02 Dec 2025 09:00:00 GMT' };
const POST_C: TestItem = { guid: 'c', title: 'Post C', date: 'Wed, 03 Dec 2025 09:00:00 GMT' };

let testDb: Awaited<ReturnType<typeof createTestDb>>;
let server: ReturnType<typeof startFeedServer>;

beforeAll(async () => {
    testDb = await createTestDb();
    server = startFeedServer();
});

afterAll(async () => {
    await server.stop();
    await testDb.close();
});

beforeEach(async () => {
    await testDb.db.execute(sql`truncate table feeds, users cascade`);
});

afterEach(() => {
    mock.restore();
});

// A minimal RSS 2.0 document with these items, so a test can add, edit or drop one between fetches.
function rss(posts: TestItem[]): string {
    const entries = posts.map(
        (post) =>
            `<item>${post.guid === null ? '' : `<guid>${post.guid}</guid>`}<title>${post.title}</title><link>${post.link ?? `https://ingest.example/${post.guid}`}</link>` +
            `<description>About ${post.title}</description>${post.date ? `<pubDate>${post.date}</pubDate>` : ''}` +
            `${post.content ? `<content:encoded><![CDATA[${post.content}]]></content:encoded>` : ''}</item>`,
    );

    return `<?xml version="1.0"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>Ingest Test</title><link>https://ingest.example/</link>${entries.join('')}</channel></rss>`;
}

// The stored feed row at a URL (undefined if there is none).
async function feedAt(url: string) {
    const [row] = await testDb.db.select().from(feeds).where(eq(feeds.url, url));

    return row;
}

// Every stored item of a feed, by guid.
async function itemsOf(feedId: string) {
    const rows = await testDb.db.select().from(items).where(eq(items.feedId, feedId));

    return new Map(rows.map((row) => [row.guid, row]));
}

describe('first ingest', () => {
    test('stores the feed metadata, validators, bookkeeping and every item', async () => {
        server.serve('/css-tricks.xml', readFixture('curated/css-tricks.xml'), {
            headers: { 'Content-Type': 'application/rss+xml', ETag: ETAG, 'Last-Modified': LAST_MODIFIED },
        });

        const url = `${server.url}/css-tricks.xml`;

        const result = await ingestFeed(testDb.db, url, { now: T1 });

        const feed = await feedAt(url);

        expect(feed).toMatchObject({
            id: result.feedId,
            title: 'CSS-Tricks',
            siteUrl: 'https://css-tricks.com/',
            format: 'rss2',
            language: 'en-US',
            etag: ETAG,
            lastModified: LAST_MODIFIED,
            lastFetchedAt: T1,
            lastSuccessAt: T1,
            consecutiveFailures: 0,
            lastErrorCode: null,
        });
        expect(feed!.description).toBeTruthy();

        const stored = await itemsOf(result.feedId);

        expect(stored.size).toBeGreaterThan(0);
        expect(result).toMatchObject({ notModified: false, inserted: stored.size, updated: 0, unchanged: 0, movedFrom: null, mergedFeedId: null });

        const newest = Math.max(...[...stored.values()].map((item) => item.sortAt.getTime()));

        expect(feed!.latestItemAt?.getTime()).toBe(newest);
    });

    test('new articles are first seen at the database\'s clock when written, not when the fetch started', async () => {
        server.serve('/clock.xml', rss([POST_A, POST_B]));

        const before = await databaseNow(testDb.db);
        const { feedId } = await ingestFeed(testDb.db, `${server.url}/clock.xml`, { now: T1 });

        expect([...(await itemsOf(feedId)).values()].every((item) => item.firstSeenAt >= before)).toBe(true);
    });

    test('new articles are first seen when they are written, not when their transaction began', async () => {
        server.serve('/feed', rss([POST_A]));

        const { feedId } = await ingestFeed(testDb.db, `${server.url}/feed`, { now: T1 });
        const [row] = await testDb.db
            // The feed's row is new too, and its created_at is the transaction's start.
            .select({ isLater: sql<boolean>`${items.firstSeenAt} > ${feeds.createdAt}` })
            .from(items)
            .innerJoin(feeds, eq(feeds.id, items.feedId))
            .where(eq(items.feedId, feedId));

        expect(row).toEqual({ isLater: true });
    });

    test("articles without a date are listed in the feed's own order, and later ones go above them", async () => {
        const undated = (numbers: number[]) => numbers.map((n) => ({ guid: `u${n}`, title: `Undated ${n}` }));
        const listed = async (feedId: string) => {
            const rows = await testDb.db.select({ guid: items.guid }).from(items).where(eq(items.feedId, feedId)).orderBy(desc(items.sortAt), desc(items.id));

            return rows.map((item) => item.guid);
        };

        server.serve('/feed', rss(undated([8, 7, 6, 5, 4, 3, 2, 1])));

        const { feedId } = await ingestFeed(testDb.db, `${server.url}/feed`, { now: T1 });

        expect(await listed(feedId)).toEqual(['u8', 'u7', 'u6', 'u5', 'u4', 'u3', 'u2', 'u1']);

        server.serve('/feed', rss(undated([10, 9, 8, 7, 6, 5, 4, 3])));
        await ingestFeed(testDb.db, `${server.url}/feed`, { now: T2 });

        expect(await listed(feedId)).toEqual(['u10', 'u9', 'u8', 'u7', 'u6', 'u5', 'u4', 'u3', 'u2', 'u1']);
    });

    test('an article stored after a page loaded stays unread after that page\'s "mark all as read"', async () => {
        const reader = await newUser(testDb.db);
        const url = `${server.url}/late.xml`;

        server.serve('/late.xml', rss([POST_A]));

        const { feedId } = await ingestFeed(testDb.db, url, { now: T1 });

        await testDb.db.insert(subscriptions).values({ slug: uniqueSlug(), userId: reader, feedId });

        const asOf = await databaseNow(testDb.db);

        // A refresh that started before the page loaded (now: T1) stores B after it.
        server.serve('/late.xml', rss([POST_A, POST_B]));
        await ingestFeed(testDb.db, url, { now: T1 });
        await markAllRead(testDb.db, reader, { scope: { kind: 'feed', feedId }, asOf });

        const late = (await itemsOf(feedId)).get('b')!;

        expect((await getItem(testDb.db, reader, { id: late.id }, { kind: 'all' })).item.isRead).toBe(false);
    });

    test("stores the blocks a feed repeats in its articles (a membership plea), to drop when they're read", async () => {
        const footer = '<p>Support our newsroom: become a member for as little as $5 a month.</p>';
        const entries = [1, 2, 3, 4].map(
            (index) =>
                `<item><guid>r${index}</guid><title>Story ${index}</title><link>https://ingest.example/r${index}</link><description><![CDATA[<p>Story ${index} opens with its own reporting.</p>${footer}]]></description></item>`,
        );

        server.serve('/repeats.xml', `<?xml version="1.0"?><rss version="2.0"><channel><title>Repeats</title>${entries.join('')}</channel></rss>`);

        await ingestFeed(testDb.db, `${server.url}/repeats.xml`, { now: T1 });

        expect((await feedAt(`${server.url}/repeats.xml`))?.repeatedBlocks).toEqual(['support our newsroom: become a member for as little as $5 a month.']);
    });

    test('a URL whose first fetch fails stores nothing', async () => {
        const err = await httpErrorFrom(ingestFeed(testDb.db, `${server.url}/missing`, { now: T1 }));

        expect(err.code).toBe('http_4xx');
        expect(await testDb.db.select().from(feeds)).toEqual([]);
    });
});

describe('short ids', () => {
    const TAKEN = 'AAAAAAAA';

    // An item in another feed that already holds TAKEN, so a new item drawing it clashes on the unique index.
    async function takeShortId() {
        const [feed] = await testDb.db.insert(feeds).values({ url: `https://taken.example/${crypto.randomUUID()}`, title: 'Taken' }).returning({ id: feeds.id });

        await testDb.db.insert(items).values({ feedId: feed!.id, guid: 'taken', title: 'T', summary: 'S', contentHtml: '<p>S</p>', hasFullContent: false, contentHash: 'h', shortId: TAKEN });
    }

    test('a new article gets an 8-character base58 short id', async () => {
        server.serve('/short.xml', rss([POST_A, POST_B]));

        const { feedId } = await ingestFeed(testDb.db, `${server.url}/short.xml`, { now: T1 });

        for (const item of (await itemsOf(feedId)).values())
            expect(item.shortId).toMatch(SHORT_ID_PATTERN);
    });

    test('a clash draws new ids and stores every article', async () => {
        await takeShortId();
        server.serve('/clash.xml', rss([POST_A, POST_B]));

        const draw = spyOn(shortIds, 'createShortId').mockReturnValueOnce(TAKEN);
        const { feedId } = await ingestFeed(testDb.db, `${server.url}/clash.xml`, { now: T1 });
        const stored = [...(await itemsOf(feedId)).values()];

        expect(stored).toHaveLength(2);
        expect(stored.map((item) => item.shortId)).not.toContain(TAKEN);
        expect(draw.mock.calls.length).toBeGreaterThan(2);
    });

    test('three clashes in a row give up and store nothing', async () => {
        await takeShortId();
        server.serve('/stuck.xml', rss([POST_A]));
        spyOn(shortIds, 'createShortId').mockReturnValue(TAKEN);

        const url = `${server.url}/stuck.xml`;

        expect(ingestFeed(testDb.db, url, { now: T1 })).rejects.toThrow();
        expect(await feedAt(url)).toBeUndefined();
    });
});

describe('re-fetching', () => {
    test('unchanged content creates no duplicates and keeps ids and first_seen_at', async () => {
        server.serve('/same.xml', rss([POST_A, POST_B]));

        const url = `${server.url}/same.xml`;
        const first = await ingestFeed(testDb.db, url, { now: T1 });
        const before = await itemsOf(first.feedId);

        const second = await ingestFeed(testDb.db, url, { now: T2 });

        expect(second).toMatchObject({ feedId: first.feedId, inserted: 0, updated: 0, unchanged: 2 });
        expect(await itemsOf(first.feedId)).toEqual(before);
        expect((await feedAt(url))!.lastSuccessAt).toEqual(T2);
    });

    test('an edited article is updated in place and keeps its first_seen_at', async () => {
        server.serve('/edit.xml', rss([POST_A, POST_B]));

        const url = `${server.url}/edit.xml`;
        const { feedId } = await ingestFeed(testDb.db, url, { now: T1 });
        const before = (await itemsOf(feedId)).get('a')!;

        server.serve('/edit.xml', rss([{ ...POST_A, title: 'Post A (corrected)' }, POST_B]));

        const result = await ingestFeed(testDb.db, url, { now: T2 });

        const after = (await itemsOf(feedId)).get('a')!;

        expect(result).toMatchObject({ inserted: 0, updated: 1, unchanged: 1 });
        expect(after.title).toBe('Post A (corrected)');
        expect(after.contentHash).not.toBe(before.contentHash);
        expect(after.id).toBe(before.id);
        expect(after.shortId).toBe(before.shortId);
        expect(after.firstSeenAt).toEqual(before.firstSeenAt);
    });

    const FIELDS = { title: 'Post', link: 'https://ingest.example/a', author: 'Ada', description: 'About it.', content: '<p>The body.</p>', image: 'https://ingest.example/a.png', comments: 'https://talk.example/a', date: 'Mon, 01 Dec 2025 09:00:00 GMT', updated: '2025-12-01T10:00:00Z' };

    test.each([
        ['title', 'Post, corrected'],
        ['link', 'https://ingest.example/a-moved'],
        ['author', 'Grace'],
        ['description', 'More about it.'],
        // As long as it was: a longer one would also count as the full article.
        ['content', '<p>The text.</p>'],
        ['image', 'https://ingest.example/b.png'],
        ['comments', 'https://talk.example/b'],
        ['date', 'Tue, 02 Dec 2025 09:00:00 GMT'],
        ['updated', '2025-12-05T10:00:00Z'],
    ] as const)('an article with only its %s changed counts as edited', async (field, value) => {
        const feed = (fields: typeof FIELDS) => `<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:media="http://search.yahoo.com/mrss/" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>Fields</title><link>https://ingest.example/</link><item><guid>a</guid><title>${fields.title}</title><link>${fields.link}</link><dc:creator>${fields.author}</dc:creator><description>${fields.description}</description><content:encoded><![CDATA[${fields.content}]]></content:encoded><media:content url="${fields.image}" medium="image"/><comments>${fields.comments}</comments><pubDate>${fields.date}</pubDate><atom:updated>${fields.updated}</atom:updated></item></channel></rss>`;
        const url = `${server.url}/fields.xml`;

        server.serve('/fields.xml', feed(FIELDS));
        await ingestFeed(testDb.db, url, { now: T1 });
        expect((await ingestFeed(testDb.db, url, { now: T1 })).unchanged).toBe(1);

        server.serve('/fields.xml', feed({ ...FIELDS, [field]: value }));
        expect((await ingestFeed(testDb.db, url, { now: T2 })).updated).toBe(1);
    });

    test('a date that moved is stored', async () => {
        server.serve('/date-edit.xml', rss([POST_A]));

        const url = `${server.url}/date-edit.xml`;
        const { feedId } = await ingestFeed(testDb.db, url, { now: T1 });

        server.serve('/date-edit.xml', rss([{ ...POST_A, date: 'Thu, 04 Dec 2025 09:00:00 GMT' }]));

        const result = await ingestFeed(testDb.db, url, { now: T2 });

        expect(result.updated).toBe(1);
        expect((await itemsOf(feedId)).get('a')!.publishedAt).toEqual(new Date('2025-12-04T09:00:00.000Z'));
    });

    test("an edit keeps a summary read from the article's page while the feed still sends none", async () => {
        const bare = (title: string) => `<?xml version="1.0"?><rss version="2.0"><channel><title>Bare</title><item><guid>a</guid><title>${title}</title><link>https://ingest.example/a</link></item></channel></rss>`;

        server.serve('/bare.xml', bare('Post A'));

        const url = `${server.url}/bare.xml`;
        const { feedId } = await ingestFeed(testDb.db, url, { now: T1 });

        await testDb.db.update(items).set({ summary: 'From the page.' }).where(eq(items.feedId, feedId));
        server.serve('/bare.xml', bare('Post A (corrected)'));
        await ingestFeed(testDb.db, url, { now: T2 });

        expect((await itemsOf(feedId)).get('a')).toMatchObject({ title: 'Post A (corrected)', summary: 'From the page.' });
    });

    test("a new link drops the old page's summary, and its page is read again", async () => {
        const linked = (link: string) => `<?xml version="1.0"?><rss version="2.0"><channel><title>Moved</title><item><guid>a</guid><title>A</title><link>${link}</link></item></channel></rss>`;

        server.serve('/moved.xml', linked('https://ingest.example/old'));

        const url = `${server.url}/moved.xml`;
        const { feedId } = await ingestFeed(testDb.db, url, { now: T1 });

        await testDb.db.update(items).set({ summary: 'From the old page.', pageCheckedAt: T1 }).where(eq(items.feedId, feedId));
        server.serve('/moved.xml', linked('https://ingest.example/new'));
        await ingestFeed(testDb.db, url, { now: T2 });

        expect((await itemsOf(feedId)).get('a')).toMatchObject({ summary: '', pageCheckedAt: null });
    });

    test("the feed's own summary, once it sends one, replaces the page's", async () => {
        server.serve('/later.xml', '<?xml version="1.0"?><rss version="2.0"><channel><title>Later</title><item><guid>a</guid><title>A</title></item></channel></rss>');

        const url = `${server.url}/later.xml`;
        const { feedId } = await ingestFeed(testDb.db, url, { now: T1 });

        await testDb.db.update(items).set({ summary: 'From the page.' }).where(eq(items.feedId, feedId));
        server.serve('/later.xml', `<?xml version="1.0"?><rss version="2.0"><channel><title>Later</title><item><guid>a</guid><title>A</title><description>The feed's own.</description></item></channel></rss>`);
        await ingestFeed(testDb.db, url, { now: T2 });

        expect((await itemsOf(feedId)).get('a')!.summary).toBe("The feed's own.");
    });

    test('a new article is added and latest_item_at moves forward', async () => {
        server.serve('/grow.xml', rss([POST_A, POST_B]));

        const url = `${server.url}/grow.xml`;
        const { feedId } = await ingestFeed(testDb.db, url, { now: T1 });
        const betweenFetches = await databaseNow(testDb.db);

        server.serve('/grow.xml', rss([POST_A, POST_B, POST_C]));

        const result = await ingestFeed(testDb.db, url, { now: T2 });

        const stored = await itemsOf(feedId);

        expect(result).toMatchObject({ inserted: 1, updated: 0, unchanged: 2 });
        expect(stored.get('c')!.firstSeenAt >= betweenFetches).toBe(true);
        expect(stored.get('a')!.firstSeenAt <= betweenFetches).toBe(true);
        expect((await feedAt(url))!.latestItemAt).toEqual(new Date('2025-12-03T09:00:00.000Z'));
    });

    test('an article that drops out of the feed is kept', async () => {
        server.serve('/shrink.xml', rss([POST_A, POST_B]));

        const url = `${server.url}/shrink.xml`;
        const { feedId } = await ingestFeed(testDb.db, url, { now: T1 });

        server.serve('/shrink.xml', rss([POST_B]));
        await ingestFeed(testDb.db, url, { now: T2 });

        expect([...(await itemsOf(feedId)).keys()].sort()).toEqual(['a', 'b']);
    });

    test('an unchanged re-fetch sends no item rows, and one edit sends exactly one', async () => {
        server.serve('/budget.xml', rss([POST_A, POST_B, POST_C]));

        const url = `${server.url}/budget.xml`;

        await ingestFeed(testDb.db, url, { now: T1 });

        testDb.queries.length = 0;
        await ingestFeed(testDb.db, url, { now: T2 });
        expect(testDb.queries.filter((query) => /^(insert into|update) "items"/.test(query))).toEqual([]);
        expect(testDb.queries).toHaveLength(3);

        server.serve('/budget.xml', rss([POST_A, { ...POST_B, title: 'Post B v2' }, POST_C]));
        testDb.queries.length = 0;
        await ingestFeed(testDb.db, url, { now: T3 });

        const itemInserts = testDb.queries.filter((query) => query.startsWith('insert into "items"'));

        expect(itemInserts).toHaveLength(1);
        expect(itemInserts[0]!.match(/\), \(/g)).toBeNull();
    });
});

describe('the daily limit on new articles', () => {
    // Stores `count` articles for the feed at `url`, first seen at `firstSeenAt`.
    async function alreadyStored(feedId: string, count: number, firstSeenAt: Date) {
        await testDb.db.insert(items).values(
            Array.from({ length: count }, (_, i) => ({ feedId, guid: `old-${i}`, title: 'Old', summary: '', contentHtml: '', hasFullContent: false, contentHash: 'h', firstSeenAt })),
        );
    }

    test('a feed that changes its ids every time stops at 2,000 new articles a day; edits still arrive', async () => {
        const url = `${server.url}/endless.xml`;

        server.serve('/endless.xml', rss([POST_A]));

        const { feedId } = await ingestFeed(testDb.db, url, { now: T1 });

        await alreadyStored(feedId, 1_998, await databaseNow(testDb.db));
        server.serve('/endless.xml', rss([{ ...POST_A, title: 'Post A v2' }, POST_B, POST_C]));

        // One of the two new ones fits: 1 + 1,998 + 1.
        expect(await ingestFeed(testDb.db, url, { now: T2 })).toMatchObject({ inserted: 1, updated: 1 });
        expect((await itemsOf(feedId)).get('a')?.title).toBe('Post A v2');
        expect((await itemsOf(feedId)).size).toBe(2_000);
    });

    test('yesterday\'s articles don\'t count, so the rest arrive the next day', async () => {
        const url = `${server.url}/busy.xml`;

        server.serve('/busy.xml', rss([POST_A]));

        const { feedId } = await ingestFeed(testDb.db, url, { now: T1 });
        const now = await databaseNow(testDb.db);

        await alreadyStored(feedId, 1_999, new Date(now.getTime() - 25 * 60 * 60 * 1000));
        server.serve('/busy.xml', rss([POST_A, POST_B, POST_C]));

        expect(await ingestFeed(testDb.db, url, { now: T2 })).toMatchObject({ inserted: 2 });
    });
});

describe('the daily limit on new text', () => {
    const MB = 1024 * 1024;

    // Article text of about this many megabytes: real words, as a feed may send.
    const text = (megabytes: number) => `<p>${'word '.repeat((megabytes * MB) / 5)}</p>`;

    const storedText = async (feedId: string) => [...(await itemsOf(feedId)).values()].reduce((sum, item) => sum + item.contentHtml.length, 0);

    afterEach(() => {
        setSystemTime();
    });

    test('a feed stops at 20 MB a day, in new articles and longer ones; short ones still arrive, and the rest the next day', async () => {
        const url = `${server.url}/heavy.xml`;
        // Each fetch: four other articles of 0.9 MB, and the same small one.
        const fetchBatch = (batch: number, small: TestItem = POST_A) => {
            server.serve('/heavy.xml', rss([small, ...[1, 2, 3, 4].map((n) => ({ ...POST_B, guid: `${batch}-${n}`, title: `Long ${batch}-${n}`, content: text(0.9) }))]));

            return ingestFeed(testDb.db, url, { now: T1 });
        };

        const { feedId } = await fetchBatch(1);

        for (const batch of [2, 3, 4, 5, 6])
            await fetchBatch(batch);

        const full = await storedText(feedId);

        // 22 of them fit.
        expect(full).toBeGreaterThan(19 * MB);
        expect(full).toBeLessThanOrEqual(20 * MB);

        // Nothing more of that size, also not as an edit of an article that was short; a short edit is stored.
        expect(await fetchBatch(7, { ...POST_A, content: text(0.9) })).toMatchObject({ inserted: 0, updated: 0 });
        expect(await fetchBatch(7, { ...POST_A, title: 'Post A v2' })).toMatchObject({ inserted: 0, updated: 1 });
        expect(await storedText(feedId)).toBeLessThanOrEqual(20 * MB);

        setSystemTime(new Date(Date.now() + 25 * 60 * 60 * 1000));
        expect(await fetchBatch(7, { ...POST_A, title: 'Post A v2' })).toMatchObject({ inserted: 4, updated: 0, unchanged: 1 });
    }, 30_000);

    test('what was left out is asked for again, though the feed says it has not changed since', async () => {
        const url = `${server.url}/heavy-cached.xml`;
        const serve = (batch: number) => server.serve('/heavy-cached.xml', rss([1, 2, 3, 4].map((n) => ({ ...POST_B, guid: `${batch}-${n}`, title: `Long ${batch}-${n}`, content: text(0.9) }))), { headers: { 'Content-Type': 'application/rss+xml', ETag: `"${batch}"`, 'Last-Modified': LAST_MODIFIED } });

        for (const batch of [1, 2, 3, 4, 5]) {
            serve(batch);
            await ingestFeed(testDb.db, url, { now: T1 });
        }

        expect(await feedAt(url)).toMatchObject({ etag: '"5"', lastModified: LAST_MODIFIED });

        serve(6);
        expect(await ingestFeed(testDb.db, url, { now: T1 })).toMatchObject({ inserted: 2 });
        // Without them the next fetch gets the whole feed, not a 304.
        expect(await feedAt(url)).toMatchObject({ etag: null, lastModified: null });
    }, 30_000);

    test('an article that gets shorter gives its room back', async () => {
        const url = `${server.url}/swinging.xml`;
        const swing = (size: number) => {
            server.serve('/swinging.xml', rss([1, 2, 3, 4].map((n) => ({ ...POST_B, guid: `${n}`, title: `Article ${n}`, content: text(size) }))));

            return ingestFeed(testDb.db, url, { now: T1 });
        };

        await swing(0.9);

        // 3.6 MB added and taken away each time: far over 20 MB if only the adding counted.
        for (let round = 0; round < 6; round++) {
            expect(await swing(0.001)).toMatchObject({ updated: 4 });
            expect(await swing(0.9)).toMatchObject({ updated: 4 });
        }
    }, 30_000);

    test('a feed that rewrites its long articles on every fetch is not held up', async () => {
        const url = `${server.url}/rewritten.xml`;

        for (let version = 1; version <= 7; version++) {
            server.serve('/rewritten.xml', rss([1, 2, 3, 4].map((n) => ({ ...POST_B, guid: `${n}`, title: `Long ${n}, version ${version}`, content: text(0.9) }))));
            expect(await ingestFeed(testDb.db, url, { now: T1 })).toMatchObject(version === 1 ? { inserted: 4 } : { updated: 4 });
        }

        server.serve('/rewritten.xml', rss([POST_C]));
        expect(await ingestFeed(testDb.db, url, { now: T1 })).toMatchObject({ inserted: 1 });
    }, 30_000);
});

describe('304 Not Modified', () => {
    test('counts as a success and leaves items and metadata alone', async () => {
        const url = `${server.url}/cached.xml`;
        const { feedId } = await ingestFeed(testDb.db, url, { now: T1 });
        const itemsBefore = await itemsOf(feedId);

        await testDb.db
            .update(feeds)
            .set({ consecutiveFailures: 2, lastErrorCode: 'timeout', lastErrorMessage: 'slow', title: 'Renamed locally' })
            .where(eq(feeds.id, feedId));

        const result = await ingestFeed(testDb.db, url, { now: T2 });

        expect(server.lastHeaders['/cached.xml']!.get('if-none-match')).toBe(ETAG);
        expect(result).toMatchObject({ feedId, notModified: true, inserted: 0, updated: 0, unchanged: 0 });
        expect(await feedAt(url)).toMatchObject({
            lastFetchedAt: T2,
            lastSuccessAt: T2,
            consecutiveFailures: 0,
            lastErrorCode: null,
            lastErrorMessage: null,
            etag: ETAG,
            lastModified: LAST_MODIFIED,
            title: 'Renamed locally',
        });
        expect(await itemsOf(feedId)).toEqual(itemsBefore);
    });

    test('a 304 for a feed that disappeared during the fetch fails with a clear error, not a TypeError', async () => {
        const url = `${server.url}/cached.xml`;

        await ingestFeed(testDb.db, url, { now: T1 });

        // Another ingest renames or merges the stored row away while this fetch is in flight.
        const fetchUpstream = spyOn(feedsFetch, 'fetchUpstream').mockImplementation(async () => {
            await testDb.db.delete(feeds).where(eq(feeds.url, url));

            return { notModified: true, finalUrl: url, redirect: null, validators: { etag: null, lastModified: null } };
        });

        const err = await ingestFeed(testDb.db, url, { now: T2 }).then(
            () => null,
            (thrown: unknown) => thrown,
        );

        expect(fetchUpstream).toHaveBeenCalled();
        expect(err).not.toBeInstanceOf(TypeError);
        // Trying again works, and the address, which can hold a private token, isn't in what gets logged.
        expect(err).toMatchObject({ status: 503, code: 'busy', retryable: true });
        expect((err as Error).message).not.toContain('/cached.xml');
    });

    test('a 304 for a URL with no stored feed is a bad gateway, and nothing is stored', async () => {
        const url = `${server.url}/always-not-modified`;

        const err = await httpErrorFrom(ingestFeed(testDb.db, url, { now: T1 }));

        expect(err.code).toBe('http_5xx');
        expect(err.upstreamStatus).toBe(304);
        expect(await testDb.db.select().from(feeds)).toEqual([]);
    });

    test('a 304 after a permanent redirect moves the stored feed to the new URL and keeps its validators', async () => {
        const oldUrl = `${server.url}/moved-to-cached`;
        const newUrl = `${server.url}/cached.xml`;
        const [old] = await testDb.db.insert(feeds).values({ url: oldUrl, title: 'Old', etag: ETAG, lastModified: LAST_MODIFIED }).returning();

        const result = await ingestFeed(testDb.db, oldUrl, { now: T1 });

        expect(result).toMatchObject({ feedId: old!.id, url: newUrl, movedFrom: oldUrl, mergedFeedId: null, notModified: true });
        expect(await feedAt(oldUrl)).toBeUndefined();
        expect(await feedAt(newUrl)).toMatchObject({ id: old!.id, etag: ETAG, lastModified: LAST_MODIFIED, lastSuccessAt: T1 });
    });

    test("a 304 after a permanent redirect onto a stored feed merges into it and writes the old feed's validators there", async () => {
        const newUrl = `${server.url}/cached.xml`;
        const keep = await ingestFeed(testDb.db, newUrl, { now: T1 });

        await testDb.db.update(feeds).set({ etag: '"target"', lastModified: 'Wed, 01 Jan 2025 00:00:00 GMT' }).where(eq(feeds.id, keep.feedId));

        const oldUrl = `${server.url}/moved-to-cached`;
        const [old] = await testDb.db.insert(feeds).values({ url: oldUrl, title: 'Old', etag: ETAG, lastModified: LAST_MODIFIED }).returning();

        const result = await ingestFeed(testDb.db, oldUrl, { now: T2 });

        expect(result).toMatchObject({ feedId: keep.feedId, url: newUrl, movedFrom: oldUrl, mergedFeedId: old!.id, notModified: true });
        expect(await feedAt(oldUrl)).toBeUndefined();
        expect(await feedAt(newUrl)).toMatchObject({ id: keep.feedId, etag: ETAG, lastModified: LAST_MODIFIED, lastSuccessAt: T2 });
    });
});

describe('failures', () => {
    test('a failed fetch is recorded on the stored feed and rethrown; failures count up', async () => {
        server.serve('/flaky.xml', rss([POST_A]));

        const url = `${server.url}/flaky.xml`;
        const { feedId } = await ingestFeed(testDb.db, url, { now: T1 });
        const before = await feedAt(url);

        server.serve('/flaky.xml', 'boom', { status: 500 });

        const err = await httpErrorFrom(ingestFeed(testDb.db, url, { now: T2 }));

        expect(err.code).toBe('http_5xx');

        const after = await feedAt(url);

        expect(after).toMatchObject({
            lastFetchedAt: T2,
            lastSuccessAt: T1,
            lastErrorCode: 'http_5xx',
            lastErrorStatus: 500,
            consecutiveFailures: 1,
            title: before!.title,
            etag: before!.etag,
        });
        expect(after!.lastErrorMessage).toContain('500');
        expect((await itemsOf(feedId)).size).toBe(1);

        await httpErrorFrom(ingestFeed(testDb.db, url, { now: T3 }));
        expect((await feedAt(url))!.consecutiveFailures).toBe(2);
    });

    test('a success after failures resets the count and clears the error', async () => {
        server.serve('/recovers.xml', rss([POST_A]));

        const url = `${server.url}/recovers.xml`;
        const { feedId } = await ingestFeed(testDb.db, url, { now: T1 });

        await testDb.db
            .update(feeds)
            .set({ consecutiveFailures: 3, lastErrorCode: 'timeout', lastErrorMessage: 'slow', lastErrorStatus: null, lastErrorRetryable: true })
            .where(eq(feeds.id, feedId));

        await ingestFeed(testDb.db, url, { now: T2 });

        expect(await feedAt(url)).toMatchObject({
            consecutiveFailures: 0,
            lastErrorCode: null,
            lastErrorMessage: null,
            lastErrorStatus: null,
            lastErrorRetryable: false,
            lastSuccessAt: T2,
        });
    });

    // Each case stores a working feed at the path first, then makes the path fail in one way. A redirect loop is the
    // `network` case that is permanent, which code and status alone can't tell from a dropped connection.
    const failures: Array<{ name: string; code: string; status: number | null; retryable: boolean; fail: (path: string) => void }> = [
        { name: 'a 404', code: 'http_4xx', status: 404, retryable: false, fail: (path) => server.serve(path, 'gone', { status: 404 }) },
        { name: 'a 503', code: 'http_5xx', status: 503, retryable: true, fail: (path) => server.serve(path, 'busy', { status: 503 }) },
        { name: 'a redirect loop', code: 'network', status: null, retryable: false, fail: (path) => server.serve(path, '', { status: 302, headers: { Location: path } }) },
        {
            name: 'a web page',
            code: 'not_a_feed',
            status: null,
            retryable: false,
            fail: (path) => server.serve(path, '<!doctype html><html><body>Hi</body></html>'),
        },
        {
            name: 'a body over 5 MB',
            code: 'too_large',
            status: null,
            retryable: false,
            fail: (path) => server.serve(path, new Uint8Array(6 * 1024 * 1024).fill(32)),
        },
    ];

    for (const { name, code, status, retryable, fail } of failures) {
        test(`${name} is recorded as ${code}, ${retryable ? 'temporary' : 'permanent'}`, async () => {
            const path = `/fails-${code}.xml`;

            server.serve(path, rss([POST_A]));

            const url = `${server.url}${path}`;

            await ingestFeed(testDb.db, url, { now: T1 });

            fail(path);
            await httpErrorFrom(ingestFeed(testDb.db, url, { now: T2 }));

            expect(await feedAt(url)).toMatchObject({ lastErrorCode: code, lastErrorStatus: status, lastErrorRetryable: retryable, consecutiveFailures: 1 });
        });
    }

    test('a timeout is recorded as timeout', async () => {
        const url = `${server.url}/slow`;

        await testDb.db.insert(feeds).values({ url, title: 'Slow feed' });

        const err = await httpErrorFrom(ingestFeed(testDb.db, url, { now: T1 }));

        expect(err.code).toBe('timeout');
        expect(await feedAt(url)).toMatchObject({ lastErrorCode: 'timeout', lastErrorStatus: null, lastErrorRetryable: true, consecutiveFailures: 1, lastFetchedAt: T1 });
    });

    test("a busy host isn't the feed failing: the 429 is rethrown and nothing is recorded", async () => {
        server.serve('/busy-host.xml', rss([POST_A]));

        const url = `${server.url}/busy-host.xml`;

        await ingestFeed(testDb.db, url, { now: T1 });

        const before = await feedAt(url);

        const acquire = spyOn(feedsFetch.hostLimiter, 'acquire').mockResolvedValue(null);

        const err = await httpErrorFrom(ingestFeed(testDb.db, url, { now: T2 }));

        expect(acquire).toHaveBeenCalled();
        expect(err).toMatchObject({ status: 429, code: 'rate_limited', retryAfterSeconds: 5 });
        expect(await feedAt(url)).toEqual(before);
    });

    test('text that Postgres refuses is recorded on the feed, so readers see it and can check again', async () => {
        server.serve('/refused.xml', rss([POST_A]));

        const url = `${server.url}/refused.xml`;

        await testDb.db.insert(feeds).values({ url, title: 'Before' });
        await testDb.db.execute(sql`create function refuse_text() returns trigger language plpgsql as $$ begin raise exception 'refused' using errcode = '22021'; end $$`);
        await testDb.db.execute(sql`create trigger refuse_text before insert on items for each row execute function refuse_text()`);

        try {
            const output = recordOutput();

            // The feed's error to the caller, as a reader may be waiting; what Postgres said goes to the log.
            expect(await httpErrorFrom(ingestFeed(testDb.db, url, { now: T1 }))).toMatchObject({ status: 422, code: 'parse_error' });
            expect(output.logged.join('\n')).toContain('PostgresError [22021]');
        } finally {
            await testDb.db.execute(sql`drop trigger refuse_text on items`);
            await testDb.db.execute(sql`drop function refuse_text`);
        }

        expect(await feedAt(url)).toMatchObject({ title: 'Before', lastFetchedAt: T1, consecutiveFailures: 1, lastErrorCode: 'parse_error' });
    });

    test('a NUL character in a feed no longer stops it', async () => {
        server.serve('/nul.xml', rss([{ ...POST_A, title: 'Post\0 A' }, { ...POST_B, title: 'Post&#0; B' }]));

        const { feedId, inserted } = await ingestFeed(testDb.db, `${server.url}/nul.xml`, { now: T1 });

        expect(inserted).toBe(2);
        expect((await itemsOf(feedId)).get('a')?.title).toBe('Post A');
    });

    test('a database error rolls everything back and records nothing', async () => {
        server.serve('/db-error.xml', rss([POST_A]));

        const url = `${server.url}/db-error.xml`;

        await testDb.db.insert(feeds).values({ url, title: 'Before' });
        await testDb.db.execute(sql`create function reject_items() returns trigger language plpgsql as $$ begin raise exception 'items are read-only'; end $$`);
        await testDb.db.execute(sql`create trigger reject_items before insert on items for each row execute function reject_items()`);

        try {
            const err = await ingestFeed(testDb.db, url, { now: T1 }).catch((thrown: unknown) => thrown);

            expect(err).not.toBeInstanceOf(HttpError);
        } finally {
            await testDb.db.execute(sql`drop trigger reject_items on items`);
            await testDb.db.execute(sql`drop function reject_items`);
        }

        expect(await feedAt(url)).toMatchObject({ title: 'Before', lastFetchedAt: null, lastSuccessAt: null, consecutiveFailures: 0, lastErrorCode: null });
    });
});

describe('a manual retry', () => {
    test('a failure records the error but leaves the failure count and next fetch time alone', async () => {
        server.serve('/manual-fails.xml', rss([POST_A]));

        const url = `${server.url}/manual-fails.xml`;

        await ingestFeed(testDb.db, url, { now: T1 });
        server.serve('/manual-fails.xml', 'boom', { status: 500 });
        await httpErrorFrom(ingestFeed(testDb.db, url, { now: T2 }));

        const before = await feedAt(url);

        server.serve('/manual-fails.xml', 'gone', { status: 404 });

        const err = await httpErrorFrom(ingestFeed(testDb.db, url, { now: T3, manual: true }));

        expect(err.code).toBe('http_4xx');
        expect(await feedAt(url)).toMatchObject({
            lastFetchedAt: T3,
            lastSuccessAt: T1,
            lastErrorCode: 'http_4xx',
            lastErrorStatus: 404,
            lastErrorRetryable: false,
            consecutiveFailures: before!.consecutiveFailures,
            nextFetchAt: before!.nextFetchAt,
        });
    });

    test('a success counts like any other: the count resets and the next fetch is in about 15 minutes', async () => {
        server.serve('/manual-recovers.xml', rss([POST_A]));

        const url = `${server.url}/manual-recovers.xml`;

        await ingestFeed(testDb.db, url, { now: T1 });
        server.serve('/manual-recovers.xml', 'boom', { status: 500 });
        await httpErrorFrom(ingestFeed(testDb.db, url, { now: T2 }));
        server.serve('/manual-recovers.xml', rss([POST_A, POST_B]));

        const { feedId, inserted } = await ingestFeed(testDb.db, url, { now: T3, manual: true });
        const feed = await feedAt(url);

        expect(inserted).toBe(1);
        expect(feed).toMatchObject({ consecutiveFailures: 0, lastErrorCode: null, lastSuccessAt: T3 });
        expect((feed!.nextFetchAt.getTime() - T3.getTime()) / 60_000).toBeWithin(13.5, 16.5);
        expect((await itemsOf(feedId)).size).toBe(2);
    });
});

describe('next fetch time', () => {
    // Checks the feed at `url` is due again about `minutes` after `from`, within the ±10% jitter.
    async function expectNextFetchIn(url: string, from: Date, minutes: number) {
        const feed = await feedAt(url);
        const actualMinutes = (feed!.nextFetchAt.getTime() - from.getTime()) / 60_000;

        expect(actualMinutes).toBeGreaterThanOrEqual(minutes * 0.9);
        expect(actualMinutes).toBeLessThanOrEqual(minutes * 1.1);
    }

    test('a new feed, then a 304, are each fetched again in about 15 minutes (±10%)', async () => {
        const url = `${server.url}/cached.xml`;

        await ingestFeed(testDb.db, url, { now: T1 });

        await expectNextFetchIn(url, T1, 15);

        const second = await ingestFeed(testDb.db, url, { now: T2 });

        expect(second.notModified).toBe(true);
        await expectNextFetchIn(url, T2, 15);
    });

    test('temporary failures back off 30 min, 1 h, 2 h (±10%)', async () => {
        server.serve('/backs-off.xml', rss([POST_A]));

        const url = `${server.url}/backs-off.xml`;

        await ingestFeed(testDb.db, url, { now: T1 });
        server.serve('/backs-off.xml', 'boom', { status: 500 });

        for (const minutes of [30, 60, 120]) {
            await httpErrorFrom(ingestFeed(testDb.db, url, { now: T2 }));
            await expectNextFetchIn(url, T2, minutes);
        }
    });

    test('a permanent failure (410 Gone) waits about 6 hours (±10%)', async () => {
        server.serve('/goes-away.xml', rss([POST_A]));

        const url = `${server.url}/goes-away.xml`;

        await ingestFeed(testDb.db, url, { now: T1 });
        server.serve('/goes-away.xml', 'gone', { status: 410 });
        await httpErrorFrom(ingestFeed(testDb.db, url, { now: T2 }));

        await expectNextFetchIn(url, T2, 6 * 60);
    });
});

describe('redirects', () => {
    test('a permanent redirect moves the stored URL and keeps the feed id', async () => {
        const oldUrl = `${server.url}/moved-permanently`;
        const [old] = await testDb.db.insert(feeds).values({ url: oldUrl, title: 'Old' }).returning();

        const result = await ingestFeed(testDb.db, oldUrl, { now: T1 });

        expect(result).toMatchObject({ feedId: old!.id, url: `${server.url}/feed.xml`, movedFrom: oldUrl, mergedFeedId: null });
        expect(await feedAt(oldUrl)).toBeUndefined();
        expect((await feedAt(`${server.url}/feed.xml`))!.id).toBe(old!.id);
    });

    test('a temporary redirect keeps the stored URL', async () => {
        const url = `${server.url}/moved-temporarily`;

        await testDb.db.insert(feeds).values({ url, title: 'Old' });

        const result = await ingestFeed(testDb.db, url, { now: T1 });

        expect(result).toMatchObject({ url, movedFrom: null });
        expect(await feedAt(url)).toBeDefined();
        expect(await feedAt(`${server.url}/feed.xml`)).toBeUndefined();
    });

    test('a new URL that permanently redirects to a stored feed reuses that feed', async () => {
        const target = await ingestFeed(testDb.db, `${server.url}/feed.xml`, { now: T1 });

        const result = await ingestFeed(testDb.db, `${server.url}/moved-permanently`, { now: T2 });

        expect(result).toMatchObject({ feedId: target.feedId, inserted: 0, movedFrom: null });
        expect(await testDb.db.select({ id: feeds.id }).from(feeds)).toEqual([{ id: target.feedId }]);
    });

    test('when another fetch stores the new address first, the move is tried again and merges into that one', async () => {
        const realMove = feedsMerge.applyPermanentRedirect;
        const move = spyOn(feedsMerge, 'applyPermanentRedirect').mockImplementationOnce(async () => {
            throw Object.assign(new Error('duplicate key'), { constraint: 'feeds_url_unique' });
        }).mockImplementation(realMove);
        const { feedId } = await ingestFeed(testDb.db, `${server.url}/feed.xml`, { now: T1 });

        expect(move).toHaveBeenCalledTimes(2);
        expect((await itemsOf(feedId)).size).toBeGreaterThan(0);
    });

    test('a permanent redirect onto a stored feed merges the old feed into it', async () => {
        const keep = await ingestFeed(testDb.db, `${server.url}/feed.xml`, { now: T1 });
        const sharedGuid = [...(await itemsOf(keep.feedId)).keys()][0]!;
        const keptItem = (await itemsOf(keep.feedId)).get(sharedGuid)!;

        const oldUrl = `${server.url}/moved-permanently`;
        const [old] = await testDb.db.insert(feeds).values({ url: oldUrl, title: 'Old copy' }).returning();
        const oldItem = { feedId: old!.id, summary: '', contentHtml: '', hasFullContent: false, contentHash: 'old' };
        const [duplicate] = await testDb.db
            .insert(items)
            .values({ ...oldItem, guid: sharedGuid, title: 'Same article, old feed' })
            .returning();
        const [onlyOld] = await testDb.db
            .insert(items)
            .values({ ...oldItem, guid: 'only-in-old-feed', title: 'Old-only article' })
            .returning();

        const both = await newUser(testDb.db);
        const oldOnly = await newUser(testDb.db);

        await testDb.db.insert(subscriptions).values([
            { userId: both, feedId: keep.feedId, customTitle: 'Kept', slug: uniqueSlug() },
            { userId: both, feedId: old!.id, customTitle: 'Dropped', slug: uniqueSlug() },
            { userId: oldOnly, feedId: old!.id, slug: uniqueSlug() },
        ]);
        await testDb.db.insert(bookmarks).values({ userId: oldOnly, itemId: duplicate!.id });
        await testDb.db.insert(itemReadStates).values({ userId: oldOnly, itemId: duplicate!.id, isRead: true });

        const result = await ingestFeed(testDb.db, oldUrl, { now: T2 });

        expect(result).toMatchObject({ feedId: keep.feedId, movedFrom: oldUrl, mergedFeedId: old!.id });
        expect(await testDb.db.select().from(feeds).where(eq(feeds.id, old!.id))).toEqual([]);

        const merged = await itemsOf(keep.feedId);

        expect(merged.get(sharedGuid)!.id).toBe(keptItem.id);
        expect(merged.get('only-in-old-feed')!.id).toBe(onlyOld!.id);

        expect(await testDb.db.select({ itemId: bookmarks.itemId }).from(bookmarks)).toEqual([{ itemId: keptItem.id }]);
        expect(await testDb.db.select({ itemId: itemReadStates.itemId }).from(itemReadStates)).toEqual([{ itemId: keptItem.id }]);

        const subs = await testDb.db
            .select({ userId: subscriptions.userId, feedId: subscriptions.feedId, customTitle: subscriptions.customTitle })
            .from(subscriptions);

        expect(subs).toHaveLength(2);
        expect(subs).toContainEqual({ userId: both, feedId: keep.feedId, customTitle: 'Kept' });
        expect(subs).toContainEqual({ userId: oldOnly, feedId: keep.feedId, customTitle: null });
    });

    test('a merge keeps one bookmark and one read state when a reader has them on both copies of an item', async () => {
        const keep = await ingestFeed(testDb.db, `${server.url}/feed.xml`, { now: T1 });
        const sharedGuid = [...(await itemsOf(keep.feedId)).keys()][0]!;
        const keptItem = (await itemsOf(keep.feedId)).get(sharedGuid)!;

        const oldUrl = `${server.url}/moved-permanently`;
        const [old] = await testDb.db.insert(feeds).values({ url: oldUrl, title: 'Old copy' }).returning();
        const [duplicate] = await testDb.db
            .insert(items)
            .values({ feedId: old!.id, guid: sharedGuid, title: 'Old copy', summary: '', contentHtml: '', hasFullContent: false, contentHash: 'old' })
            .returning();

        const reader = await newUser(testDb.db);

        await testDb.db.insert(bookmarks).values([
            { userId: reader, itemId: keptItem.id },
            { userId: reader, itemId: duplicate!.id },
        ]);
        await testDb.db.insert(itemReadStates).values([
            { userId: reader, itemId: keptItem.id, isRead: false },
            { userId: reader, itemId: duplicate!.id, isRead: true },
        ]);

        await ingestFeed(testDb.db, oldUrl, { now: T2 });

        expect(await testDb.db.select({ itemId: bookmarks.itemId }).from(bookmarks)).toEqual([{ itemId: keptItem.id }]);
        expect(await testDb.db.select({ itemId: itemReadStates.itemId, isRead: itemReadStates.isRead }).from(itemReadStates)).toEqual([
            { itemId: keptItem.id, isRead: false },
        ]);
    });

    test("a merge moves the old feed's starter entry to the kept feed, unless the kept feed has its own", async () => {
        const keep = await ingestFeed(testDb.db, `${server.url}/feed.xml`, { now: T1 });
        const oldUrl = `${server.url}/moved-permanently`;
        const [old] = await testDb.db.insert(feeds).values({ url: oldUrl, title: 'Old copy' }).returning();

        await testDb.db.insert(starterFeeds).values({ feedId: old!.id, categoryId: 'frontend', title: 'Frontend', position: 3 });
        await ingestFeed(testDb.db, oldUrl, { now: T2 });

        expect(await testDb.db.select().from(starterFeeds)).toEqual([{ feedId: keep.feedId, categoryId: 'frontend', title: 'Frontend', position: 3 }]);

        const [secondOld] = await testDb.db.insert(feeds).values({ url: oldUrl, title: 'Old copy again' }).returning();

        await testDb.db.insert(starterFeeds).values({ feedId: secondOld!.id, categoryId: 'design', title: 'Design', position: 7 });
        await ingestFeed(testDb.db, oldUrl, { now: T3 });

        expect(await testDb.db.select().from(starterFeeds)).toEqual([{ feedId: keep.feedId, categoryId: 'frontend', title: 'Frontend', position: 3 }]);
    });
});

describe('odd feeds', () => {
    // Stores a fixture from test/fixtures/feeds/ and returns the result with the stored items.
    async function ingestFixture(path: string) {
        server.serve(`/${path}`, readFixture(path));

        const result = await ingestFeed(testDb.db, `${server.url}/${path}`, { now: T1 });

        return { result, stored: await itemsOf(result.feedId) };
    }

    test('duplicate guids are stored once', async () => {
        const { result, stored } = await ingestFixture('odd/duplicate-guids.xml');

        expect(stored.size).toBe(result.inserted);
        expect(result.warnings.join(' ')).toContain('duplicate');
    });

    test('an item with missing fields is stored with fallbacks', async () => {
        const { stored } = await ingestFixture('odd/missing-fields.xml');

        expect(stored.size).toBeGreaterThan(0);
        expect([...stored.values()].every((item) => item.title.length > 0)).toBe(true);
    });

    test('an empty channel stores the feed with no items and no latest_item_at', async () => {
        const { result, stored } = await ingestFixture('odd/empty-channel.xml');

        expect(stored.size).toBe(0);
        expect(result.warnings).toContain('The feed has no items');
        expect((await feedAt(`${server.url}/odd/empty-channel.xml`))!.latestItemAt).toBeNull();
    });

    test('undated items sort by when they were first seen', async () => {
        const { stored } = await ingestFixture('odd/atom-no-dates.xml');

        const undated = [...stored.values()].filter((item) => item.publishedAt === null);

        expect(undated.length).toBeGreaterThan(0);
        expect(undated.every((item) => item.sortAt.getTime() === item.firstSeenAt.getTime())).toBe(true);
    });

    test('scripts and event handlers never reach the database', async () => {
        const { stored } = await ingestFixture('odd/xss.xml');

        for (const item of stored.values())
            expect(item.contentHtml).not.toMatch(/<script|\son\w+=/i);
    });

    test('a truncated feed is stored with a warning', async () => {
        const { result, stored } = await ingestFixture('odd/malformed-unclosed.xml');

        expect(stored.size).toBeGreaterThan(0);
        expect(result.warnings.join(' ')).toContain('parsed partially');
    });
});

describe('items with nothing to read', () => {
    // Hacker News: a "Comments" link as the description, and the discussion in <comments>.
    const hn = (description: string) =>
        `<?xml version="1.0"?><rss version="2.0"><channel><title>HN</title><link>https://news.ycombinator.com/</link><item><guid>a</guid><title>New versions of CockroachDB</title><link>https://www.cockroachlabs.com/blog/v26</link><description><![CDATA[${description}]]></description><comments>https://news.ycombinator.com/item?id=1</comments></item></channel></rss>`;

    test('stores the flag and the discussion link', async () => {
        server.serve('/hn.xml', hn('<a href="https://news.ycombinator.com/item?id=1">Comments</a>'));

        const { feedId } = await ingestFeed(testDb.db, `${server.url}/hn.xml`, { now: T1 });

        expect((await itemsOf(feedId)).get('a')).toMatchObject({ isLinkOnly: true, discussionUrl: 'https://news.ycombinator.com/item?id=1' });
    });

    test('an item that later sends its text loses the flag', async () => {
        server.serve('/hn.xml', hn('<a href="https://news.ycombinator.com/item?id=1">Comments</a>'));

        const { feedId } = await ingestFeed(testDb.db, `${server.url}/hn.xml`, { now: T1 });

        server.serve('/hn.xml', hn('<p>CockroachDB 26.1 adds vector indexes.</p>'));
        await ingestFeed(testDb.db, `${server.url}/hn.xml`, { now: T2 });

        expect((await itemsOf(feedId)).get('a')).toMatchObject({ isLinkOnly: false, discussionUrl: 'https://news.ycombinator.com/item?id=1' });
    });
});

describe('images with no alt text', () => {
    // Long enough for normalize to call it a whole article.
    const ARTICLE = `<p>${'A sentence of the article. '.repeat(80)}</p>`;

    test('a full article with an image that has no alt is marked for a page lookup', async () => {
        server.serve('/undescribed.xml', rss([{ ...POST_A, content: `${ARTICLE}<img src="https://ingest.example/chart.png">` }]));

        const { feedId } = await ingestFeed(testDb.db, `${server.url}/undescribed.xml`, { now: T1 });

        expect((await itemsOf(feedId)).get('a')!.hasUndescribedImages).toBe(true);
    });

    test("a preview with an image that has no alt is marked too: the reader shows the feed's preview", async () => {
        server.serve('/preview.xml', rss([{ ...POST_A, content: '<p>Opening.</p><img src="https://ingest.example/chart.png">' }]));

        const { feedId } = await ingestFeed(testDb.db, `${server.url}/preview.xml`, { now: T1 });
        const stored = (await itemsOf(feedId)).get('a')!;

        expect(stored.hasFullContent).toBe(false);
        expect(stored.hasUndescribedImages).toBe(true);
    });

    test('an item with no picture, or a full article whose images all have alt, is not marked', async () => {
        server.serve('/described.xml', rss([POST_A, { ...POST_B, content: `${ARTICLE}<img src="https://ingest.example/chart.png" alt="Chart">` }]));

        const { feedId } = await ingestFeed(testDb.db, `${server.url}/described.xml`, { now: T1 });
        const stored = await itemsOf(feedId);

        expect(stored.get('a')!.hasUndescribedImages).toBe(false);
        expect(stored.get('b')!.hasUndescribedImages).toBe(false);
    });

    test('an edited article keeps the alt text read from its page; a new link clears it', async () => {
        const post: TestItem = { ...POST_A, content: `${ARTICLE}<img src="https://ingest.example/chart.png">` };
        const url = `${server.url}/alts.xml`;

        server.serve('/alts.xml', rss([post]));

        const { feedId } = await ingestFeed(testDb.db, url, { now: T1 });

        await testDb.db.update(items).set({ imageAlts: { chart: 'Sales' } }).where(eq(items.feedId, feedId));
        server.serve('/alts.xml', rss([{ ...post, title: 'Post A (corrected)' }]));
        await ingestFeed(testDb.db, url, { now: T2 });

        expect((await itemsOf(feedId)).get('a')!.imageAlts).toEqual({ chart: 'Sales' });

        server.serve('/alts.xml', rss([{ ...post, title: 'Post A (corrected)', link: 'https://ingest.example/moved' }]));
        await ingestFeed(testDb.db, url, { now: T3 });

        expect((await itemsOf(feedId)).get('a')!.imageAlts).toBeNull();
    });
});

// Status pages and alerts: no id, and every item links to the same page.
describe('items without an id that share one link', () => {
    const alert = (title: string, day: number): TestItem => ({ guid: null, title, date: `Mon, ${String(day).padStart(2, '0')} Dec 2025 09:00:00 GMT`, link: 'https://ingest.example/status' });
    const [A, B, C, D] = [alert('Alert A', 1), alert('Alert B', 2), alert('Alert C', 3), alert('Alert D', 4)] as const;

    // What the feed listed at each fetch → the titles stored in the end, and how many articles were ever new.
    async function fetchEach(listings: TestItem[][]) {
        const url = `${server.url}/alerts.xml`;
        let inserted = 0;

        for (const listing of listings) {
            server.serve('/alerts.xml', rss(listing));
            inserted += (await ingestFeed(testDb.db, url, { now: T1 })).inserted;
        }

        return { titles: [...(await itemsOf((await feedAt(url))!.id)).values()].map((item) => item.title).sort(), inserted };
    }

    test.each([
        ['three at a time, one of them new each time', [[A, B, C], [B, C, D]], ['Alert A', 'Alert B', 'Alert C', 'Alert D']],
        ['one, two, one, two', [[A], [B, A], [B], [C, B]], ['Alert A', 'Alert B', 'Alert C']],
        ['two at first, then a new one alone', [[B, A], [C]], ['Alert A', 'Alert B', 'Alert C']],
        ['the same two every time', [[B, A], [B, A], [B, A]], ['Alert A', 'Alert B']],
        ['one listed twice', [[A, A], [A]], ['Alert A']],
    ])('%s: each is an article of its own, new once', async (_name, listings, titles) => {
        expect(await fetchEach(listings)).toEqual({ titles, inserted: titles.length });
    });

    // The link is the id of one item, and would be the other's: two rows with one id make Postgres refuse them all.
    test('an item whose id is the link of one without an id: both are stored, in any order, and the next fetch brings nothing', async () => {
        const withId: TestItem = { ...A, guid: 'https://ingest.example/status' };

        expect(await fetchEach([[withId, B], [withId, B]])).toEqual({ titles: ['Alert A', 'Alert B'], inserted: 2 });
        await testDb.db.execute(sql`truncate table feeds cascade`);
        // The one without an id was there first, under the link.
        expect((await fetchEach([[B], [B, withId], [withId, B]])).titles).toEqual(['Alert A', 'Alert B']);
    });

    // "Current conditions": one item that is written over all day.
    test('one item that keeps changing stays one article', async () => {
        expect(await fetchEach([[A], [B], [C], [D]])).toEqual({ titles: ['Alert D'], inserted: 1 });
    });

    test('items with links of their own keep their link as their id', async () => {
        const post = (name: string): TestItem => ({ guid: null, title: name, link: `https://ingest.example/${name}` });

        await fetchEach([[post('one'), post('two')]]);

        expect([...(await itemsOf((await feedAt(`${server.url}/alerts.xml`))!.id)).keys()].sort()).toEqual(['https://ingest.example/one', 'https://ingest.example/two']);
    });
});

describe('a feed over the size limit', () => {
    // One paragraph: thousands would take long enough to clean for a busy machine to reach the limit on reading time first.
    const LONG = `<p>${'word '.repeat(144_000)}</p>`;
    const posts = (order: (day: number) => number) => Array.from({ length: 10 }, (_, index): TestItem => {
        const day = order(index + 1);

        return { guid: `p${day}`, title: `Post ${day}`, date: `Mon, ${String(day).padStart(2, '0')} Dec 2025 09:00:00 GMT`, content: LONG };
    });

    test('is read up to there: its newest articles, each whole', async () => {
        const xml = rss(posts((day) => 11 - day));

        expect(xml.length).toBeGreaterThan(5 * 1024 * 1024);
        server.serve('/big.xml', xml);

        const { feedId, inserted, warnings } = await ingestFeed(testDb.db, `${server.url}/big.xml`, { now: T1 });
        const stored = await itemsOf(feedId);

        expect(inserted).toBe(7);
        expect([...stored.keys()].sort()).toEqual(['p10', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9']);
        expect(new Set([...stored.values()].map((item) => item.contentHtml.length)).size).toBe(1);
        expect(warnings).toEqual(['The feed is over the size limit; only its first 7 items were read']);
    });

    // Its new articles come last, past what is read: it would look healthy, and never bring one.
    test('is refused when it lists its oldest first', async () => {
        server.serve('/big.xml', rss(posts((day) => day)));

        expect((await httpErrorFrom(ingestFeed(testDb.db, `${server.url}/big.xml`, { now: T1 }))).code).toBe('too_large');
    });
});
