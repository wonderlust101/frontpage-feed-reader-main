// applyPermanentRedirect against an in-memory Postgres: which permanent redirects move or merge a stored feed. The
// redirects are made up, so nothing is fetched.

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import type { FeedRedirect } from '@frontpage/shared';
import { eq, sql } from 'drizzle-orm';
import { applyPermanentRedirect } from '../../../src/modules/feeds/feeds.merge';
import { feeds } from '../../../src/modules/feeds/feeds.schema';
import { items } from '../../../src/modules/items/items.schema';
import { subscriptions } from '../../../src/modules/subscriptions/subscriptions.schema';
import { newFeed, newUser, uniqueSlug } from '../../helpers/factories';
import { createTestDb } from '../../helpers/test-db';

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

// Runs applyPermanentRedirect for a stored feed, as if fetching `from` had permanently redirected to `to`.
function redirectStored(feedId: string, from: string, to: string) {
    const redirect: FeedRedirect = { permanent: true, from, to };

    return testDb.db.transaction((tx) => applyPermanentRedirect(tx, feedId, from, redirect));
}

async function urlOf(feedId: string) {
    const [row] = await testDb.db.select({ url: feeds.url }).from(feeds).where(eq(feeds.id, feedId));

    return row?.url;
}

describe('applyPermanentRedirect', () => {
    test('a permanent redirect to another host leaves the stored feed where it is: no move, no merge', async () => {
        const attackerUrl = 'https://attacker.example/feed';
        const popularUrl = 'https://popular.example/feed';
        const attacker = await newFeed(testDb.db, { url: attackerUrl });
        const popular = await newFeed(testDb.db, { url: popularUrl });

        await testDb.db
            .insert(items)
            .values({ feedId: attacker, guid: 'planted', title: 'Planted', summary: '', contentHtml: '', hasFullContent: false, contentHash: 'planted' });

        expect(await redirectStored(attacker, attackerUrl, popularUrl)).toEqual({ url: attackerUrl, movedFrom: null, mergedFeedId: null });
        expect(await urlOf(attacker)).toBe(attackerUrl);
        expect(await urlOf(popular)).toBe(popularUrl);
        expect(await testDb.db.$count(items, eq(items.feedId, popular))).toBe(0);
    });

    test('a permanent redirect to an unstored URL on another host doesn\'t rename the stored feed', async () => {
        const url = 'https://old-host.example/feed';
        const feedId = await newFeed(testDb.db, { url });

        expect(await redirectStored(feedId, url, 'https://new-host.example/feed')).toEqual({ url, movedFrom: null, mergedFeedId: null });
        expect(await urlOf(feedId)).toBe(url);
    });

    test('a permanent redirect back to its own address changes nothing: the feed and its followers stay', async () => {
        const url = 'https://loop.example/feed';
        const feedId = await newFeed(testDb.db, { url });

        await testDb.db.insert(subscriptions).values({ slug: uniqueSlug(), userId: await newUser(testDb.db), feedId });

        expect(await redirectStored(feedId, url, url)).toEqual({ url, movedFrom: null, mergedFeedId: null });
        expect(await urlOf(feedId)).toBe(url);
        expect(await testDb.db.$count(subscriptions, eq(subscriptions.feedId, feedId))).toBe(1);
    });

    test('http → https on the same host still moves the feed', async () => {
        const from = 'http://blog.example/feed';
        const to = 'https://blog.example/feed';
        const feedId = await newFeed(testDb.db, { url: from });

        expect(await redirectStored(feedId, from, to)).toEqual({ url: to, movedFrom: from, mergedFeedId: null });
        expect(await urlOf(feedId)).toBe(to);
    });

    test('adding or removing www. counts as the same host', async () => {
        const withWww = 'https://www.example.com/feed';
        const withoutWww = 'https://example.com/rss';
        const first = await newFeed(testDb.db, { url: withWww });
        const second = await newFeed(testDb.db, { url: withoutWww });

        expect((await redirectStored(first, withWww, 'https://example.com/feed')).movedFrom).toBe(withWww);
        expect((await redirectStored(second, withoutWww, 'https://www.example.com/rss')).movedFrom).toBe(withoutWww);
    });
});
