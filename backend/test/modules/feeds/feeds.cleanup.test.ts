// deleteUnusedFeeds against an in-memory Postgres (PGlite): what goes, and above all what stays.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test';
import { eq, sql } from 'drizzle-orm';
import { logger } from '../../../src/config/logger';
import { bookmarks, feeds, itemReadStates, items, starterFeeds, subscriptions } from '../../../src/db/schema';
import { deleteUnusedFeeds } from '../../../src/modules/feeds/feeds.cleanup';
import { newFeed, newUser, uniqueSlug } from '../../helpers/factories';
import { createTestDb } from '../../helpers/test-db';

const DAY_MS = 24 * 60 * 60 * 1000;

let testDb: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
    testDb = await createTestDb();
});

afterAll(async () => {
    await testDb.close();
});

beforeEach(async () => {
    await testDb.db.execute(sql`truncate table feeds, users cascade`);
});

afterEach(() => {
    mock.restore();
});

const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

// A feed nobody has, last checked `days` ago, with one article.
async function oldFeed(days = 31, title = 'Example') {
    const feedId = await newFeed(testDb.db, { title, updatedAt: daysAgo(days), createdAt: daysAgo(90) });
    const [item] = await testDb.db
        .insert(items)
        .values({ feedId, guid: 'a', title: 'A', summary: '', contentHtml: '<p>A</p>', hasFullContent: true, contentHash: 'h' })
        .returning({ id: items.id });

    return { feedId, itemId: item!.id };
}

const isThere = async (feedId: string) => (await testDb.db.$count(feeds, eq(feeds.id, feedId))) === 1;

describe('goes', () => {
    test('a feed nobody has, 30 days after its last check, with its articles and the marks on them; the log says which', async () => {
        const logged = spyOn(logger, 'info');
        const { feedId, itemId } = await oldFeed();

        await testDb.db.insert(itemReadStates).values({ userId: await newUser(testDb.db), itemId, isRead: true });
        await deleteUnusedFeeds(testDb.db);

        expect(await isThere(feedId)).toBe(false);
        expect(await testDb.db.$count(items)).toBe(0);
        expect(await testDb.db.$count(itemReadStates)).toBe(0);
        expect(logged.mock.calls).toEqual([[{ feedId, host: 'feeds.example' }, 'Unused feed deleted']]);
    });

    test('every other one, when one can’t be deleted; the log names it', async () => {
        const logged = spyOn(logger, 'error');
        const { feedId: stuck } = await oldFeed(40, 'Stuck');

        await oldFeed();
        await oldFeed();
        await testDb.db.execute(sql`create function refuse() returns trigger language plpgsql as 'begin raise exception ''no''; end'`);
        await testDb.db.execute(sql`create trigger refuse before delete on feeds for each row when (old.title = 'Stuck') execute function refuse()`);

        try {
            await deleteUnusedFeeds(testDb.db);
        } finally {
            await testDb.db.execute(sql`drop function refuse cascade`);
        }

        expect(await testDb.db.select({ id: feeds.id }).from(feeds)).toEqual([{ id: stuck }]);
        expect(logged.mock.calls).toEqual([[{ feedId: stuck, error: expect.stringContaining('PostgresError') }, 'Unused feed not deleted']]);
    });

    test('none any more once the server is stopping: the rest wait for the next time', async () => {
        for (let i = 0; i < 3; i++)
            await oldFeed();

        let asked = 0;

        await deleteUnusedFeeds(testDb.db, () => ++asked > 2);
        expect(await testDb.db.$count(feeds)).toBe(1);

        await deleteUnusedFeeds(testDb.db);
        expect(await testDb.db.$count(feeds)).toBe(0);
    });
});

describe('stays', () => {
    test('one that somebody follows, however long ago it was checked', async () => {
        const { feedId } = await oldFeed(400);

        await testDb.db.insert(subscriptions).values({ userId: await newUser(testDb.db), feedId, slug: uniqueSlug() });
        await deleteUnusedFeeds(testDb.db);

        expect(await isThere(feedId)).toBe(true);
        expect(await testDb.db.$count(items)).toBe(1);
    });

    test('one of the catalogue', async () => {
        const { feedId } = await oldFeed();

        await testDb.db.insert(starterFeeds).values({ feedId, categoryId: 'design', title: 'Example', position: 0 });
        await deleteUnusedFeeds(testDb.db);

        expect(await isThere(feedId)).toBe(true);
    });

    test('one with a bookmarked article, all its articles with it', async () => {
        const { feedId, itemId } = await oldFeed();

        await testDb.db.insert(items).values({ feedId, guid: 'b', title: 'B', summary: '', contentHtml: '', hasFullContent: false, contentHash: 'h' });
        await testDb.db.insert(bookmarks).values({ userId: await newUser(testDb.db), itemId });
        await deleteUnusedFeeds(testDb.db);

        expect(await testDb.db.$count(items, eq(items.feedId, feedId))).toBe(2);
    });

    test('one the last check of which crashed: its try counts too, or it would go at once when its reader leaves', async () => {
        const feedId = await newFeed(testDb.db, { lastFetchedAt: daysAgo(40), createdAt: daysAgo(90), updatedAt: daysAgo(1) });

        await deleteUnusedFeeds(testDb.db);

        expect(await isThere(feedId)).toBe(true);
    });

    test('one checked less than 30 days ago: whoever unsubscribed may come back', async () => {
        const { feedId } = await oldFeed(29);

        await deleteUnusedFeeds(testDb.db);

        expect(await isThere(feedId)).toBe(true);
    });
});
