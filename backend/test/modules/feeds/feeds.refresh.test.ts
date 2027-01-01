// The background refresh against an in-memory Postgres (PGlite) and the fake feed server, with a fixed clock: which feeds a
// burst picks, backoff, 304s, isolation of slow and broken feeds, and claims.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, setSystemTime, spyOn, test } from 'bun:test';
import { DrizzleQueryError, eq, sql } from 'drizzle-orm';
import { logger } from '../../../src/config/logger';
import { feeds, items, starterFeeds, subscriptions } from '../../../src/db/schema';
import * as feedsIngest from '../../../src/modules/feeds/feeds.ingest';
import { refreshDueFeeds } from '../../../src/modules/feeds/feeds.refresh';
import { hostLimiter } from '../../../src/modules/feeds/feeds.fetch';
import { ETAG, startFeedServer } from '../../helpers/feed-server';
import { newFeed, newUser, uniqueSlug } from '../../helpers/factories';
import { createTestDb } from '../../helpers/test-db';

const T1 = new Date('2026-02-01T10:00:00.000Z');
const MINUTE_MS = 60 * 1000;
const WINDOW_MS = 15 * MINUTE_MS;
const NOTHING = { fetched: 0, notModified: 0, failed: 0, deferred: 0, crashed: 0 };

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
    setSystemTime();
});

// A feed at `path` on the fake server that one reader follows, due at `nextFetchAt` (a minute before T1 by default).
async function followedFeed(path: string, nextFetchAt = new Date(T1.getTime() - MINUTE_MS)): Promise<string> {
    const feedId = await newFeed(testDb.db, { url: `${server.url}${path}`, nextFetchAt });
    const userId = await newUser(testDb.db);

    await testDb.db.insert(subscriptions).values({ slug: uniqueSlug(), userId, feedId });

    return feedId;
}

// One burst at `now` with the usual 15-minute window.
function refreshAt(now: Date, options: { concurrency?: number } = {}) {
    return refreshDueFeeds(testDb.db, { dueWithinMs: WINDOW_MS, clock: () => now, ...options });
}

async function feedRow(feedId: string) {
    const [row] = await testDb.db.select().from(feeds).where(eq(feeds.id, feedId));

    return row!;
}

// Minutes from `from` to the feed's next_fetch_at.
async function minutesUntilNextFetch(feedId: string, from: Date): Promise<number> {
    return ((await feedRow(feedId)).nextFetchAt.getTime() - from.getTime()) / MINUTE_MS;
}

describe('which feeds a burst refreshes', () => {
    test('a followed feed that is due: stored, and due again in about 15 minutes', async () => {
        const feedId = await followedFeed('/feed.xml');

        expect(await refreshAt(T1)).toEqual({ ...NOTHING, fetched: 1 });

        const row = await feedRow(feedId);

        expect(row).toMatchObject({ lastSuccessAt: T1, consecutiveFailures: 0, title: 'CDATA & Title' });
        expect(await minutesUntilNextFetch(feedId, T1)).toBeWithin(13.5, 16.51);
        expect((await testDb.db.select().from(items).where(eq(items.feedId, feedId))).length).toBeGreaterThan(0);
    });

    test('an orphan feed (nobody follows it, not a starter feed) is left alone; a starter feed nobody follows is refreshed', async () => {
        server.serve('/orphan.xml', 'never fetched');
        server.serve('/starter.xml', '<rss version="2.0"><channel><title>Starter</title></channel></rss>');

        const before = { orphan: server.hits['/orphan.xml'] ?? 0, starter: server.hits['/starter.xml'] ?? 0 };

        await newFeed(testDb.db, { url: `${server.url}/orphan.xml`, nextFetchAt: T1 });

        const starterId = await newFeed(testDb.db, { url: `${server.url}/starter.xml`, nextFetchAt: T1 });

        await testDb.db.insert(starterFeeds).values({ feedId: starterId, categoryId: 'design', title: 'Design', position: 0 });

        expect(await refreshAt(T1)).toEqual({ ...NOTHING, fetched: 1 });
        expect(server.hits['/orphan.xml'] ?? 0).toBe(before.orphan);
        expect(server.hits['/starter.xml'] ?? 0).toBe(before.starter + 1);
    });

    test('a feed due within the window is refreshed a little early; one due after it waits for a later burst', async () => {
        const soon = await followedFeed('/feed.xml', new Date(T1.getTime() + 10 * MINUTE_MS));
        const later = await followedFeed('/cached.xml', new Date(T1.getTime() + 20 * MINUTE_MS));

        expect(await refreshAt(T1)).toEqual({ ...NOTHING, fetched: 1 });
        expect((await feedRow(soon)).lastFetchedAt).toEqual(T1);
        expect((await feedRow(later)).lastFetchedAt).toBeNull();
    });

    test('a burst refreshes each feed once, even when its next fetch lands inside the window', async () => {
        // The lowest jitter: due again in 13.5 minutes, inside this burst's 15-minute window.
        spyOn(Math, 'random').mockReturnValue(0);

        const feedId = await followedFeed('/feed.xml');

        expect(await refreshAt(T1)).toEqual({ ...NOTHING, fetched: 1 });
        expect(await minutesUntilNextFetch(feedId, T1)).toBe(13.5);
    });

    test('nothing due → an empty summary and no fetches', async () => {
        await followedFeed('/feed.xml', new Date(T1.getTime() + 60 * MINUTE_MS));

        expect(await refreshAt(T1)).toEqual(NOTHING);
    });
});

describe('refreshing', () => {
    test('an unchanged feed is asked "has it changed?" and answers 304', async () => {
        const feedId = await followedFeed('/cached.xml');

        await refreshAt(T1);

        const T2 = new Date(T1.getTime() + 30 * MINUTE_MS);

        expect(await refreshAt(T2)).toEqual({ ...NOTHING, notModified: 1 });
        expect(server.lastHeaders['/cached.xml']?.get('if-none-match')).toBe(ETAG);
        expect(await feedRow(feedId)).toMatchObject({ lastSuccessAt: T2, consecutiveFailures: 0 });
    });

    test('a failing feed backs off; once it works again the count resets and the 15-minute interval is back', async () => {
        const warn = spyOn(logger, 'warn');
        const feedId = await followedFeed('/flaky.xml');

        server.serve('/flaky.xml', 'boom', { status: 500 });

        expect(await refreshAt(T1)).toEqual({ ...NOTHING, failed: 1 });
        expect(await feedRow(feedId)).toMatchObject({ consecutiveFailures: 1, lastErrorCode: 'http_5xx' });
        expect(await minutesUntilNextFetch(feedId, T1)).toBeWithin(27, 33.01);
        // The log names the feed and its host, never the full URL (it can carry a private token).
        expect(warn).toHaveBeenCalledWith({ feedId, host: '127.0.0.1', code: 'http_5xx' }, 'Feed refresh: feed failed');

        server.serve('/flaky.xml', '<rss version="2.0"><channel><title>Back</title></channel></rss>');

        const T2 = new Date(T1.getTime() + 40 * MINUTE_MS);

        expect(await refreshAt(T2)).toEqual({ ...NOTHING, fetched: 1 });
        expect(await feedRow(feedId)).toMatchObject({ consecutiveFailures: 0, lastErrorCode: null, title: 'Back' });
        expect(await minutesUntilNextFetch(feedId, T2)).toBeWithin(13.5, 16.51);
    });

    test('a feed slower than a reader would wait for is still read: nobody waits here (The Washington Post)', async () => {
        const feedId = await followedFeed('/unhurried');

        expect(await refreshAt(T1)).toEqual({ ...NOTHING, fetched: 1 });
        expect((await feedRow(feedId)).lastSuccessAt).toEqual(T1);
        await expect(feedsIngest.ingestFeed(testDb.db, `${server.url}/unhurried`)).rejects.toMatchObject({ code: 'timeout' });
    });

    test("slow feeds don't hold up the rest: two timeouts cost one timeout's wait, not two", async () => {
        const slow = [await followedFeed('/slow'), await followedFeed('/slow-body')];
        const fast = [await followedFeed('/feed.xml'), await followedFeed('/cached.xml'), await followedFeed('/gzip')];
        const startedAt = Date.now();

        expect(await refreshAt(T1, { concurrency: 3 })).toEqual({ ...NOTHING, fetched: 3, failed: 2 });
        // Each slow feed times out after twice FEED_FETCH_TIMEOUT_MS (1 s in tests); one after the other would take over 2 s.
        expect(Date.now() - startedAt).toBeLessThan(1900);

        for (const feedId of fast)
            expect((await feedRow(feedId)).lastSuccessAt).toEqual(T1);

        for (const feedId of slow)
            expect((await feedRow(feedId)).lastErrorCode).toBe('timeout');
    });

    test('a busy host defers the feed: nothing is recorded, and its claim brings it back next burst', async () => {
        const feedId = await followedFeed('/feed.xml');

        spyOn(hostLimiter, 'acquire').mockResolvedValue(null);

        expect(await refreshAt(T1)).toEqual({ ...NOTHING, deferred: 1 });
        expect(await feedRow(feedId)).toMatchObject({ lastFetchedAt: null, consecutiveFailures: 0, lastErrorCode: null });
        // Claimed until just past this burst's window, so the next burst (15 minutes on, looking 15 ahead) takes it again.
        expect(await minutesUntilNextFetch(feedId, T1)).toBe(17);
    });

    test('a feed that crashes (not a feed error) is logged and the burst goes on', async () => {
        const logged = spyOn(logger, 'error');
        const crashing = await followedFeed('/crash.xml');

        await followedFeed('/feed.xml');

        const realIngest = feedsIngest.ingestFeed;

        spyOn(feedsIngest, 'ingestFeed').mockImplementation(async (db, url, options) => {
            if (url.endsWith('/crash.xml'))
                throw new Error('unexpected bug');

            return realIngest(db, url, options);
        });

        expect(await refreshAt(T1)).toEqual({ ...NOTHING, fetched: 1, crashed: 1 });
        expect(logged).toHaveBeenCalledWith({ feedId: crashing, host: '127.0.0.1', error: expect.stringContaining('Error: unexpected bug') }, 'Feed refresh: feed crashed');
    });

    test('a crash from a failed query is logged without its values', async () => {
        const logged = spyOn(logger, 'error');

        await followedFeed('/crash.xml');
        spyOn(feedsIngest, 'ingestFeed').mockRejectedValue(
            new DrizzleQueryError('update feeds set url = $1', ['https://feed.example/rss?token=secret'], new Error('boom')),
        );

        expect(await refreshAt(T1)).toEqual({ ...NOTHING, crashed: 1 });
        expect(logged).toHaveBeenCalledTimes(1);
        expect(JSON.stringify(logged.mock.calls)).not.toContain('secret');
    });
});

// /unhurried answers after 700 ms, far past what counts as slow here (200 ms; 4 s in production).
describe('feeds that were slow lately', () => {
    const T2 = new Date(T1.getTime() + 30 * MINUTE_MS);

    test('leave most workers to the others, however many there are', async () => {
        for (let n = 1; n <= 4; n++)
            await followedFeed(`/unhurried?n=${n}`);

        await refreshAt(T1);

        // Due later than the slow ones, so after them in line.
        const quick = ['/feed.xml', '/gzip'];

        for (const path of quick)
            await followedFeed(path, new Date(T1.getTime() + 25 * MINUTE_MS));

        const ingest = spyOn(feedsIngest, 'ingestFeed');

        expect(await refreshAt(T2, { concurrency: 3 })).toEqual({ ...NOTHING, fetched: 6 });

        const order = ingest.mock.calls.map(([, url]) => url.slice(server.url.length));

        // Two slow ones may go at once; the third comes after every quick one.
        expect(order.slice(0, 4)).toEqual(expect.arrayContaining(quick));
    });

    test('get a share of the burst, then stay due for the next one, until a day after they were last slow', async () => {
        const slow = await followedFeed('/unhurried');

        await refreshAt(T1);

        const before = await feedRow(slow);
        const noTimeForSlowOnes = (now: Date) => refreshDueFeeds(testDb.db, { dueWithinMs: 0, clock: () => now });

        await followedFeed('/feed.xml');

        expect(await noTimeForSlowOnes(T2)).toEqual({ ...NOTHING, fetched: 1 });
        expect(await feedRow(slow)).toEqual(before);

        setSystemTime(new Date(Date.now() + 25 * 60 * MINUTE_MS));
        expect(await noTimeForSlowOnes(new Date(T2.getTime() + 25 * 60 * MINUTE_MS))).toEqual({ ...NOTHING, fetched: 2 });
        expect((await feedRow(slow)).lastSuccessAt).not.toEqual(before.lastSuccessAt);
    });

    test('are known from the moment a reader follows them', async () => {
        await expect(feedsIngest.ingestFeed(testDb.db, `${server.url}/unhurried?followed`)).rejects.toMatchObject({ code: 'timeout' });
        await followedFeed('/unhurried?followed', T1);

        expect(await refreshDueFeeds(testDb.db, { dueWithinMs: 0, clock: () => T1 })).toEqual(NOTHING);
    });

    test('are not the ones that only waited for a place on their host', async () => {
        const acquire = hostLimiter.acquire;

        spyOn(hostLimiter, 'acquire').mockImplementation(async (...args) => {
            await Bun.sleep(300);

            return acquire(...args);
        });
        await followedFeed('/feed.xml');

        expect(await refreshAt(T1)).toEqual({ ...NOTHING, fetched: 1 });
        expect(await refreshDueFeeds(testDb.db, { dueWithinMs: 0, clock: () => T2 })).toEqual({ ...NOTHING, fetched: 1 });
    });
});

describe('claims', () => {
    test('two bursts running at once fetch each due feed exactly once', async () => {
        const paths = ['/a.xml', '/b.xml', '/c.xml', '/d.xml', '/e.xml', '/f.xml'];

        for (const path of paths) {
            server.serve(path, `<rss version="2.0"><channel><title>${path}</title></channel></rss>`);
            await followedFeed(path);
        }

        const before = paths.map((path) => server.hits[path] ?? 0);
        const [first, second] = await Promise.all([refreshAt(T1), refreshAt(T1)]);

        expect(first.fetched + second.fetched).toBe(paths.length);
        expect(paths.map((path, i) => (server.hits[path] ?? 0) - before[i]!)).toEqual(paths.map(() => 1));
    });

    // PGlite runs one query at a time, so the test above can't show what two servers do: the claim must skip a feed another holds.
    test('a claim skips a feed another server is claiming', async () => {
        await followedFeed('/feed.xml');
        testDb.queries.length = 0;
        await refreshAt(T1);

        expect(testDb.queries[0]).toContain('for update skip locked');
    });

    test('a burst and a reader’s retry of the same feed at once store each article once', async () => {
        const feedId = await followedFeed('/both.xml');
        const post = (id: string) => `<item><guid>${id}</guid><title>Post ${id}</title><description>About it.</description></item>`;

        server.serve('/both.xml', `<rss version="2.0"><channel><title>Both</title><link>https://both.example/</link>${post('a')}${post('b')}</channel></rss>`);

        const [burst, retry] = await Promise.all([refreshAt(T1), feedsIngest.ingestFeed(testDb.db, `${server.url}/both.xml`, { now: T1, manual: true })]);

        expect(burst).toEqual({ ...NOTHING, fetched: 1 });
        expect(retry.feedId).toBe(feedId);
        expect(await testDb.db.$count(items, eq(items.feedId, feedId))).toBe(2);
    });

    test('when claiming fails (database down), the burst logs it once and returns', async () => {
        const logged = spyOn(logger, 'error');
        const closedDb = await createTestDb();

        await closedDb.close();

        expect(await refreshDueFeeds(closedDb.db, { dueWithinMs: WINDOW_MS, clock: () => T1 })).toEqual(NOTHING);
        expect(logged).toHaveBeenCalledTimes(1);
        expect(logged.mock.calls[0]?.[1]).toBe('Feed refresh: claiming due feeds failed');
    });
});
