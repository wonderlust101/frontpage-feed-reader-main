// Following catalogue feeds against an in-memory Postgres (PGlite) that holds the real catalogue: all or nothing, only
// feeds the catalogue has, each in its topic's category, and safe to repeat.

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { and, asc, desc, eq, not, sql } from 'drizzle-orm';
import { MAX_CATEGORIES, MAX_SUBSCRIPTIONS, slugify } from '@frontpage/shared';
import { CATALOGUE } from '@frontpage/shared/catalogue';
import { subscriptionUndoBody } from '@frontpage/shared/requests';
import type { Database } from '../../../src/db';
import { categories, feeds, itemReadStates, items, starterFeeds, subscriptions } from '../../../src/db/schema';
import { ingestFeed } from '../../../src/modules/feeds/feeds.ingest';
import { applyCatalogueSync } from '../../../src/modules/guest/guest.catalogue';
import { IS_READ, readStateJoin } from '../../../src/modules/items/items.queries';
import { markAllRead } from '../../../src/modules/items/items.read-state';
import { removeSubscriptions, restoreSubscriptions } from '../../../src/modules/subscriptions/subscriptions.batch';
import { followCatalogueFeeds } from '../../../src/modules/subscriptions/subscriptions.catalogue';
import { httpErrorFrom } from '../../helpers/errors';
import { SAMPLE_UUID, followManyFeeds, newCategory, newFeed, newUser, uniqueSlug } from '../../helpers/factories';
import { startFeedServer } from '../../helpers/feed-server';
import { feedIdByUrl, newGuestItem } from '../../helpers/guest-seed';
import { createTestDb } from '../../helpers/test-db';

const NOW = new Date();

let testDb: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
    testDb = await createTestDb();
});

afterAll(async () => {
    await testDb.close();
});

beforeEach(async () => {
    await testDb.db.execute(sql`truncate table feeds, users cascade`);
    await applyCatalogueSync(testDb.db, CATALOGUE);
});

// The stored ids of a catalogue category's first `count` feeds.
async function feedsOf(categoryId: string, count: number): Promise<string[]> {
    const { feeds: entries } = CATALOGUE.find((category) => category.id === categoryId)!;

    return Promise.all(entries.slice(0, count).map((feed) => feedIdByUrl(testDb.db, feed.feedUrl)));
}

// Gives a feed `count` articles a day apart, all first seen before anyone follows it: "Article 1" is the newest.
async function addArticles(feedId: string, count: number): Promise<void> {
    for (let n = 1; n <= count; n++)
        await newGuestItem(testDb.db, feedId, NOW, n, `Article ${n}`);
}

// The titles of the reader's unread articles in a feed, newest first, by the app's own read rule.
async function unreadTitles(userId: string, feedId: string): Promise<string[]> {
    const rows = await testDb.db
        .select({ title: items.title })
        .from(items)
        .innerJoin(subscriptions, and(eq(subscriptions.feedId, items.feedId), eq(subscriptions.userId, userId)))
        .leftJoin(itemReadStates, readStateJoin(userId))
        .where(and(eq(items.feedId, feedId), not(IS_READ)))
        .orderBy(desc(items.sortAt));

    return rows.map((row) => row.title);
}

// Gives the reader `count` categories in one insert.
async function fillCategories(userId: string, count: number): Promise<void> {
    await testDb.db.insert(categories).values(Array.from({ length: count }, (_, position) => ({ userId, name: `C${position}`, slug: uniqueSlug(), position })));
}

// The reader's categories in sidebar order.
function categoriesOf(userId: string) {
    return testDb.db
        .select({ id: categories.id, name: categories.name, color: categories.color })
        .from(categories)
        .where(eq(categories.userId, userId))
        .orderBy(asc(categories.position), asc(categories.id));
}

function subscriptionCount(userId: string): Promise<number> {
    return testDb.db.$count(subscriptions, eq(subscriptions.userId, userId));
}

const NOTHING_NEW = { newCategoryIds: [], newSubscriptionIds: [] };

describe('followCatalogueFeeds', () => {
    test("one feed: its 10 newest articles are unread, in a new category with the topic's name and color", async () => {
        const reader = await newUser(testDb.db);
        const [feedId] = await feedsOf('science', 1);

        await addArticles(feedId!, 12);

        const { subscriptions: followed, newCategoryIds } = await followCatalogueFeeds(testDb.db, reader, { feedIds: [feedId!] });
        const [science] = await categoriesOf(reader);

        expect(science).toMatchObject({ name: 'Science', color: 'aqua' });
        expect(newCategoryIds).toEqual([science!.id]);
        expect(followed).toMatchObject([{ feedId, categoryId: science!.id, customTitle: expect.any(String), pinPosition: null, layout: null }]);
        expect(await unreadTitles(reader, feedId!)).toEqual(Array.from({ length: 10 }, (_, index) => `Article ${index + 1}`));
    });

    test("the catalogue's title is stored only when the feed calls itself something else", async () => {
        const reader = await newUser(testDb.db);
        const [same, other, neverFetched] = await feedsOf('science', 3);

        await testDb.db.update(feeds).set({ lastSuccessAt: NOW });
        await testDb.db.update(feeds).set({ title: 'Its own name' }).where(eq(feeds.id, other!));
        // Its title is still the one the seed gave it.
        await testDb.db.update(feeds).set({ lastSuccessAt: null }).where(eq(feeds.id, neverFetched!));

        const { subscriptions: followed } = await followCatalogueFeeds(testDb.db, reader, { feedIds: [same!, other!, neverFetched!] });
        const { feeds: entries } = CATALOGUE.find((category) => category.id === 'science')!;

        expect(followed.map(({ title, customTitle }) => [title, customTitle])).toEqual([
            [entries[0]!.title, null],
            [entries[1]!.title, entries[1]!.title],
            [entries[2]!.title, entries[2]!.title],
        ]);
    });

    test('two feeds: 3 unread each, however many articles they have', async () => {
        const reader = await newUser(testDb.db);
        const [long, short] = await feedsOf('science', 2);

        await addArticles(long!, 5);
        await addArticles(short!, 2);
        await followCatalogueFeeds(testDb.db, reader, { feedIds: [long!, short!] });

        expect(await unreadTitles(reader, long!)).toEqual(['Article 1', 'Article 2', 'Article 3']);
        expect(await unreadTitles(reader, short!)).toEqual(['Article 1', 'Article 2']);
    });

    test('the same id twice counts once: one subscription, with 10 unread', async () => {
        const reader = await newUser(testDb.db);
        const [feedId] = await feedsOf('science', 1);

        await addArticles(feedId!, 12);

        const { subscriptions: followed } = await followCatalogueFeeds(testDb.db, reader, { feedIds: [feedId!, feedId!] });

        expect(followed).toHaveLength(1);
        expect(await unreadTitles(reader, feedId!)).toHaveLength(10);
    });

    test('feeds of one topic share its category; new ones and the answer follow the order asked', async () => {
        const reader = await newUser(testDb.db);
        const [travel] = await feedsOf('travel', 1);
        const [scienceA, scienceB] = await feedsOf('science', 2);
        const feedIds = [scienceB!, travel!, scienceA!];

        const { subscriptions: followed, newCategoryIds } = await followCatalogueFeeds(testDb.db, reader, { feedIds });
        const own = await categoriesOf(reader);

        expect(own.map((category) => category.name)).toEqual(['Science', 'Travel']);
        expect(newCategoryIds).toEqual(own.map((category) => category.id));
        expect(followed.map((subscription) => subscription.feedId)).toEqual(feedIds);
        expect(followed.map((subscription) => subscription.categoryId)).toEqual([own[0]!.id, own[1]!.id, own[0]!.id]);
    });

    test("uses the reader's own category with that name, in any case, and leaves it as it is", async () => {
        const reader = await newUser(testDb.db);
        const own = await newCategory(testDb.db, reader, 'science');

        const { subscriptions: followed, newCategoryIds } = await followCatalogueFeeds(testDb.db, reader, { feedIds: await feedsOf('science', 1) });

        expect(followed[0]?.categoryId).toBe(own);
        expect(newCategoryIds).toEqual([]);
        expect(await categoriesOf(reader)).toEqual([{ id: own, name: 'science', color: null }]);
    });

    test('a feed already followed comes back unchanged, without a category of its own, and the rest are added with 3 unread', async () => {
        const reader = await newUser(testDb.db);
        const [travel] = await feedsOf('travel', 1);
        const [science] = await feedsOf('science', 1);

        await addArticles(travel!, 5);
        await addArticles(science!, 5);

        const mine = await newCategory(testDb.db, reader, 'Mine');

        await testDb.db.insert(subscriptions).values({ userId: reader, feedId: travel!, categoryId: mine, customTitle: 'My Trips', slug: 'my-trips', readCutoff: sql`now()` });

        const { subscriptions: followed, newCategoryIds, newSubscriptionIds } = await followCatalogueFeeds(testDb.db, reader, { feedIds: [travel!, science!] });

        expect(followed).toMatchObject([
            { feedId: travel, categoryId: mine, title: 'My Trips', slug: 'my-trips' },
            { feedId: science, categoryId: newCategoryIds[0] },
        ]);
        // Only the one this request added.
        expect(newSubscriptionIds).toEqual([followed[1]!.id]);
        expect((await categoriesOf(reader)).map((category) => category.name)).toEqual(['Mine', 'Science']);
        expect(await unreadTitles(reader, travel!)).toEqual([]);
        expect(await unreadTitles(reader, science!)).toHaveLength(3);
    });

    test('asking again gives the same subscriptions, and nothing new', async () => {
        const reader = await newUser(testDb.db);
        const feedIds = [...(await feedsOf('travel', 1)), ...(await feedsOf('science', 1))];
        const first = await followCatalogueFeeds(testDb.db, reader, { feedIds }, NOW);

        expect(await followCatalogueFeeds(testDb.db, reader, { feedIds }, NOW)).toEqual({ subscriptions: first.subscriptions, ...NOTHING_NEW });
        expect(await subscriptionCount(reader)).toBe(2);
        expect(await categoriesOf(reader)).toHaveLength(2);
    });

    test("another reader's feeds and categories don't count: the same feed is followed by each, in a category of their own", async () => {
        const [reader, other] = [await newUser(testDb.db), await newUser(testDb.db)];
        const feedIds = await feedsOf('science', 1);

        await followManyFeeds(testDb.db, other, MAX_SUBSCRIPTIONS - 1);
        await fillCategories(other, MAX_CATEGORIES - 1);

        const others = await followCatalogueFeeds(testDb.db, other, { feedIds }, NOW);
        const ours = await followCatalogueFeeds(testDb.db, reader, { feedIds }, NOW);

        expect(ours.subscriptions).toHaveLength(1);
        expect(ours.subscriptions[0]?.id).not.toBe(others.subscriptions[0]!.id);
        expect(ours.newCategoryIds).toEqual((await categoriesOf(reader)).map((category) => category.id));
        expect(ours.newCategoryIds).toHaveLength(1);
        expect(await followCatalogueFeeds(testDb.db, other, { feedIds }, NOW)).toEqual({ subscriptions: others.subscriptions, ...NOTHING_NEW });
    });

    test('two feeds with the same title get a slug each', async () => {
        const reader = await newUser(testDb.db);
        const feedIds = await feedsOf('science', 2);

        await testDb.db.update(feeds).set({ title: 'Blog' });
        await testDb.db.update(starterFeeds).set({ title: 'Blog' });

        const { subscriptions: followed } = await followCatalogueFeeds(testDb.db, reader, { feedIds });

        expect(followed.map((subscription) => subscription.slug).sort()).toEqual(['blog', 'blog-2']);
    });

    describe('keeps the name the catalogue shows', () => {
        // A feed that calls itself something else than the catalogue does, as The New Yorker's "Everything".
        async function feedCallingItself(title: string) {
            const [feedId] = await feedsOf('science', 1);
            const catalogueTitle = CATALOGUE.find((category) => category.id === 'science')!.feeds[0]!.title;

            await testDb.db.update(feeds).set({ title }).where(eq(feeds.id, feedId!));

            return { feedId: feedId!, named: { title: catalogueTitle, customTitle: catalogueTitle, slug: slugify(catalogueTitle, 'feed'), feedTitle: title } };
        }

        test("for a feed with another title of its own: as the reader's title, and in its address", async () => {
            const reader = await newUser(testDb.db);
            const { feedId, named } = await feedCallingItself('Everything');

            expect((await followCatalogueFeeds(testDb.db, reader, { feedIds: [feedId] })).subscriptions).toMatchObject([named]);
        });

        test('followed twice at once: once, with that name', async () => {
            const reader = await newUser(testDb.db);
            const { feedId, named } = await feedCallingItself('Everything');
            const [first, second] = await Promise.all([
                followCatalogueFeeds(testDb.db, reader, { feedIds: [feedId] }, NOW),
                followCatalogueFeeds(testDb.db, reader, { feedIds: [feedId] }, NOW),
            ]);

            expect(first.subscriptions).toMatchObject([named]);
            expect(second.subscriptions).toEqual(first.subscriptions);
            expect(await subscriptionCount(reader)).toBe(1);
        });

        test('after an unfollow: undone, and followed again', async () => {
            const reader = await newUser(testDb.db);
            const { feedId, named } = await feedCallingItself('Everything');
            const follow = async () => (await followCatalogueFeeds(testDb.db, reader, { feedIds: [feedId] }, NOW)).subscriptions;
            const [first] = await follow();
            const { undo } = await removeSubscriptions(testDb.db, reader, [first!.id]);

            // As the browser sends it back: the request's own checks have to accept the catalogue's title.
            expect(await restoreSubscriptions(testDb.db, reader, subscriptionUndoBody.parse(undo), NOW)).toMatchObject({ subscriptions: [first!], failed: [] });

            await removeSubscriptions(testDb.db, reader, [first!.id]);

            expect(await follow()).toMatchObject([named]);
        });

        test('but a feed followed already keeps the name it has', async () => {
            const reader = await newUser(testDb.db);
            const { feedId } = await feedCallingItself('Everything');

            await testDb.db.insert(subscriptions).values({ userId: reader, feedId, slug: 'everything' });

            expect((await followCatalogueFeeds(testDb.db, reader, { feedIds: [feedId] })).subscriptions).toMatchObject([{ title: 'Everything', customTitle: null, slug: 'everything' }]);
        });
    });
});

// Right after a seed that added it: followed before the refresher has fetched it.
describe('a catalogue feed followed before its first download', () => {
    let server: ReturnType<typeof startFeedServer>;

    beforeAll(() => {
        server = startFeedServer();
    });

    afterAll(async () => server.stop());

    const POSTS = 20;
    const xml = `<rss version="2.0"><channel><title>New</title><link>https://new.example/</link>${Array.from({ length: POSTS }, (_, index) => (
        `<item><guid>${index}</guid><title>Post ${index + 1}</title><description>About it.</description><pubDate>${new Date(NOW.getTime() - (index + 1) * 3_600_000).toUTCString()}</pubDate></item>`
    )).join('')}</channel></rss>`;

    // Points catalogue feeds at the test server, as if just seeded.
    async function servedFeeds(count: number): Promise<{ id: string; url: string }[]> {
        const ids = await feedsOf('technology', count);

        return Promise.all(ids.map(async (id, index) => {
            const url = `${server.url}/new-${index}.xml`;

            server.serve(`/new-${index}.xml`, xml);
            await testDb.db.update(feeds).set({ url }).where(eq(feeds.id, id));

            return { id, url };
        }));
    }

    test('one that has moved to a feed others follow leaves their unread articles alone', async () => {
        const reader = await newUser(testDb.db);
        const [known, seeded] = await servedFeeds(2);

        await ingestFeed(testDb.db, known!.url);
        await followCatalogueFeeds(testDb.db, reader, { feedIds: [known!.id] });
        // They never caught up.
        await testDb.db.update(subscriptions).set({ readCutoff: new Date(0) });
        await testDb.db.delete(itemReadStates);

        server.serve('/new-1.xml', null, { status: 301, headers: { Location: '/new-0.xml' } });
        server.serve('/new-0.xml', xml.replace('<item>', `<item><guid>latest</guid><title>Latest</title><description>About it.</description><pubDate>${NOW.toUTCString()}</pubDate></item><item>`));

        expect(await ingestFeed(testDb.db, seeded!.url)).toMatchObject({ feedId: known!.id, mergedFeedId: seeded!.id, inserted: 1 });
        expect(await unreadTitles(reader, known!.id)).toHaveLength(POSTS + 1);
    });

    test('two new ones that turn out to be one: its 10 newest are unread for the followers of either', async () => {
        const [first, second] = [await newUser(testDb.db), await newUser(testDb.db)];
        const [kept, moved] = await servedFeeds(2);

        await followCatalogueFeeds(testDb.db, first, { feedIds: [kept!.id] });
        await followCatalogueFeeds(testDb.db, second, { feedIds: [moved!.id] });
        server.serve('/new-1.xml', null, { status: 301, headers: { Location: '/new-0.xml' } });

        expect(await ingestFeed(testDb.db, moved!.url)).toMatchObject({ feedId: kept!.id, mergedFeedId: moved!.id });
        expect([await unreadTitles(first, kept!.id), await unreadTitles(second, kept!.id)].map((titles) => titles.length)).toEqual([10, 10]);
    });

    test('its 10 newest are unread once it arrives, not all of it', async () => {
        const reader = await newUser(testDb.db);
        const [feed] = await servedFeeds(1);

        await followCatalogueFeeds(testDb.db, reader, { feedIds: [feed!.id] });
        await ingestFeed(testDb.db, feed!.url);

        expect(await unreadTitles(reader, feed!.id)).toEqual(Array.from({ length: 10 }, (_, index) => `Post ${index + 1}`));
    });

    test('three followed at once: 3 of each, whichever arrives last', async () => {
        const reader = await newUser(testDb.db);
        const several = await servedFeeds(3);

        await followCatalogueFeeds(testDb.db, reader, { feedIds: several.map((feed) => feed.id) });

        for (const feed of several)
            await ingestFeed(testDb.db, feed.url);

        for (const feed of several)
            expect(await unreadTitles(reader, feed.id)).toEqual(['Post 1', 'Post 2', 'Post 3']);
    });

    test('later downloads leave what is read as it is: a new article is unread, and only that', async () => {
        const reader = await newUser(testDb.db);
        const [feed] = await servedFeeds(1);

        await followCatalogueFeeds(testDb.db, reader, { feedIds: [feed!.id] });
        await ingestFeed(testDb.db, feed!.url);
        await markAllRead(testDb.db, reader, { scope: { kind: 'feed', feedId: feed!.id }, asOf: null });
        server.serve('/new-0.xml', xml.replace('<item>', '<item><guid>late</guid><title>Late</title><description>New.</description></item><item>'));
        await ingestFeed(testDb.db, feed!.url);

        expect(await unreadTitles(reader, feed!.id)).toEqual(['Late']);
    });
});

describe('followCatalogueFeeds refuses the whole request', () => {
    // Follows and expects it to be refused with nothing written.
    async function refusal(reader: string, feedIds: string[]) {
        const before = [await subscriptionCount(reader), await categoriesOf(reader)];
        const err = await httpErrorFrom(followCatalogueFeeds(testDb.db, reader, { feedIds }));

        expect([await subscriptionCount(reader), await categoriesOf(reader)]).toEqual(before);

        return { status: err.status, code: err.code, message: err.message };
    }

    test('for a stored feed outside the catalogue: 404 feed_not_found, word for word what an id nobody has gets', async () => {
        const reader = await newUser(testDb.db);
        const [science] = await feedsOf('science', 1);
        const privateFeed = await newFeed(testDb.db, { title: "Somebody's private feed" });

        const refused = await refusal(reader, [science!, privateFeed]);

        expect(refused).toMatchObject({ status: 404, code: 'feed_not_found' });
        expect(await refusal(reader, [science!, SAMPLE_UUID])).toEqual(refused);
    });

    test('for a feed outside the catalogue that the reader follows already', async () => {
        const reader = await newUser(testDb.db);
        const ownFeed = await newFeed(testDb.db);

        await testDb.db.insert(subscriptions).values({ userId: reader, feedId: ownFeed, slug: uniqueSlug() });

        expect(await refusal(reader, [ownFeed])).toMatchObject({ status: 404, code: 'feed_not_found' });
    });

    test('for one unknown id among ten', async () => {
        const reader = await newUser(testDb.db);
        const known = [...(await feedsOf('science', 5)), ...(await feedsOf('technology', 4))];

        expect(known).toHaveLength(9);
        expect(await refusal(reader, [...known, SAMPLE_UUID])).toMatchObject({ status: 404, code: 'feed_not_found' });
    });

    test('for a feed left in a category the catalogue dropped', async () => {
        const [feedId] = await feedsOf('science', 1);

        await testDb.db.update(starterFeeds).set({ categoryId: 'dropped' }).where(eq(starterFeeds.feedId, feedId!));

        expect(await refusal(await newUser(testDb.db), [feedId!])).toMatchObject({ status: 404, code: 'feed_not_found' });
    });

    test('past MAX_SUBSCRIPTIONS: 409 subscription_limit_reached, without leaving a category', async () => {
        const reader = await newUser(testDb.db);
        const [first, second] = await feedsOf('science', 2);

        await followManyFeeds(testDb.db, reader, MAX_SUBSCRIPTIONS - 1);

        expect(await refusal(reader, [first!, second!])).toMatchObject({ status: 409, code: 'subscription_limit_reached' });

        // One still fits, and at the limit a feed already followed is still answered.
        await followCatalogueFeeds(testDb.db, reader, { feedIds: [first!] });

        expect((await followCatalogueFeeds(testDb.db, reader, { feedIds: [first!] })).subscriptions).toHaveLength(1);
        expect(await refusal(reader, [second!])).toMatchObject({ status: 409, code: 'subscription_limit_reached' });
    });

    test('past MAX_CATEGORIES: 409 category_limit_reached', async () => {
        const reader = await newUser(testDb.db);

        await fillCategories(reader, MAX_CATEGORIES);

        expect(await refusal(reader, await feedsOf('science', 1))).toMatchObject({ status: 409, code: 'category_limit_reached' });
    });
});

// PGlite has one connection, so two requests never overlap here; test/live/read-state-race.live.test.ts overlaps them on
// real Postgres.
describe('two followCatalogueFeeds at once', () => {
    test("the reader's library lock comes first, then categories, then feeds, each in id order", async () => {
        const reader = await newUser(testDb.db);
        const feedIds = await feedsOf('science', 2);

        testDb.queries.length = 0;
        await followCatalogueFeeds(testDb.db, reader, { feedIds });

        const locks = testDb.queries.filter((query) => query.includes('for key share'));

        expect(testDb.queries[0]).toContain('pg_advisory_xact_lock');
        expect(locks.map((query) => /from "(\w+)"/.exec(query)?.[1])).toEqual(['categories', 'feeds']);
        expect(locks[0]).toContain('order by "categories"."id" for key share');
        expect(locks[1]).toContain('order by "feeds"."id" for key share');
    });

    test('the same call twice gives one subscription and one category, and both succeed', async () => {
        const reader = await newUser(testDb.db);
        const feedIds = await feedsOf('science', 1);
        const [first, second] = await Promise.all([
            followCatalogueFeeds(testDb.db, reader, { feedIds }, NOW),
            followCatalogueFeeds(testDb.db, reader, { feedIds }, NOW),
        ]);

        expect(second.subscriptions).toEqual(first.subscriptions);
        expect([...first.newCategoryIds, ...second.newCategoryIds]).toHaveLength(1);
        expect([...first.newSubscriptionIds, ...second.newSubscriptionIds]).toEqual([first.subscriptions[0]!.id]);
        expect(await subscriptionCount(reader)).toBe(1);
        expect(await categoriesOf(reader)).toHaveLength(1);
    });

    // Each statement repeats one unique value of what the other request added, as this request's own insert would have.
    test.each([
        ['the feed', sql`insert into subscriptions (user_id, feed_id, slug) select user_id, feed_id, 'other' from subscriptions`],
        ["the feed's slug", sql`insert into subscriptions (user_id, feed_id, slug) select s.user_id, f.id, s.slug from subscriptions s join feeds f on f.id <> s.feed_id limit 1`],
        ["the category's name", sql`insert into categories (user_id, name, slug, position) select user_id, upper(name), 'other', 1 from categories`],
        ["the category's slug", sql`insert into categories (user_id, name, slug, position) select user_id, 'Other', slug, 1 from categories`],
    ])('losing the race for %s: it runs again and answers with what the other request added', async (_what, clashingInsert) => {
        const reader = await newUser(testDb.db);
        const feedIds = await feedsOf('science', 1);
        let other: Awaited<ReturnType<typeof followCatalogueFeeds>> | undefined;

        // The first transaction ends as Postgres ends it: the other request commits, then the unique index refuses ours.
        const loseRace = async () => {
            other = await followCatalogueFeeds(testDb.db, reader, { feedIds }, NOW);
            await testDb.db.execute(clashingInsert);
        };
        const racingDb = new Proxy(testDb.db, { get: (db, key) => (key === 'transaction' && !other ? loseRace : Reflect.get(db, key)) }) as Database;

        expect(await followCatalogueFeeds(racingDb, reader, { feedIds }, NOW)).toEqual({ subscriptions: other!.subscriptions, ...NOTHING_NEW });
        expect(await subscriptionCount(reader)).toBe(1);
        expect(await categoriesOf(reader)).toHaveLength(1);
    });
});
