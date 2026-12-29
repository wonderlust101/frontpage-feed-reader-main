// applyPermanentRedirect against an in-memory Postgres: which permanent redirects move or merge a stored feed. The
// redirects are made up, so nothing is fetched.

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import type { FeedRedirect } from '@frontpage/shared';
import { and, eq, sql } from 'drizzle-orm';
import { applyPermanentRedirect } from '../../../src/modules/feeds/feeds.merge';
import { feeds } from '../../../src/modules/feeds/feeds.schema';
import { itemReadStates, items } from '../../../src/modules/items/items.schema';
import { listItems } from '../../../src/modules/items/items.service';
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
    test('another port on the same host is another site, and so is another person\'s folder', async () => {
        for (const [from, to] of [['https://shared.example:8443/feed', 'https://shared.example/feed'], ['https://shared.example/~ada/feed', 'https://shared.example/~bob/feed']] as const) {
            const stored = await newFeed(testDb.db, { url: from });

            await newFeed(testDb.db, { url: to });

            expect(await redirectStored(stored, from, to)).toEqual({ url: from, movedFrom: null, mergedFeedId: null });
            await testDb.db.execute(sql`truncate table feeds, users cascade`);
        }
    });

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

describe('what a merge does to read articles', () => {
    const FROM = 'http://blog.example/feed';
    const INTO = 'https://blog.example/feed';
    // Both copies hold the same articles; the kept one stored them a day later.
    const EARLIER = new Date('2026-03-01T00:00:00Z');
    const BETWEEN = new Date('2026-03-01T12:00:00Z');
    const LATER = new Date('2026-03-02T00:00:00Z');
    const AFTER = new Date('2026-03-03T00:00:00Z');

    async function twoCopies(guids: string[]) {
        const from = await newFeed(testDb.db, { url: FROM });
        const into = await newFeed(testDb.db, { url: INTO });

        for (const [feedId, firstSeenAt] of [[from, EARLIER], [into, LATER]] as const)
            await testDb.db.insert(items).values(guids.map((guid) => ({ feedId, guid, title: guid, summary: '', contentHtml: '', hasFullContent: false, contentHash: 'h', firstSeenAt })));

        return { from, into };
    }

    async function follower(feedId: string, readCutoff: Date | null, reader?: string) {
        const userId = reader ?? (await newUser(testDb.db));

        await testDb.db.insert(subscriptions).values({ slug: uniqueSlug(), userId, feedId, readCutoff });

        return userId;
    }

    // Marks one article of a feed, as the reader would.
    async function mark(userId: string, feedId: string, guid: string, isRead: boolean) {
        const [item] = await testDb.db.select({ id: items.id }).from(items).where(and(eq(items.feedId, feedId), eq(items.guid, guid)));

        await testDb.db.insert(itemReadStates).values({ userId, itemId: item!.id, isRead });
    }

    // Each article's title and whether the reader has read it, as every list shows it.
    async function readsOf(userId: string) {
        const page = await listItems(testDb.db, userId, { scope: { kind: 'all' }, unreadOnly: false, order: 'newest', limit: 50, cursor: null });

        return Object.fromEntries(page.items.map((item) => [item.title, item.isRead]).sort());
    }

    test('articles read in the copy merged away stay read, unread ones stay unread, and marks win', async () => {
        const { from } = await twoCopies(['a', 'b', 'c']);
        // Read everything between the two copies' first fetches.
        const caughtUp = await follower(from, BETWEEN);
        const neverRead = await follower(from, null);

        await mark(caughtUp, from, 'b', false);
        await mark(neverRead, from, 'c', true);

        const before = [await readsOf(caughtUp), await readsOf(neverRead)];

        await redirectStored(from, FROM, INTO);

        expect(before).toEqual([{ a: true, b: false, c: true }, { a: false, b: false, c: true }]);
        expect([await readsOf(caughtUp), await readsOf(neverRead)]).toEqual(before);
    });

    test('the kept copy\'s own readers see no change, nor do those who follow both', async () => {
        const { from, into } = await twoCopies(['a', 'b']);
        const ofKept = await follower(into, BETWEEN);
        const ofBoth = await follower(into, BETWEEN);

        await follower(from, AFTER, ofBoth);

        await redirectStored(from, FROM, INTO);

        expect(await readsOf(ofKept)).toEqual({ a: false, b: false });
        expect(await readsOf(ofBoth)).toEqual({ a: false, b: false });
    });

    test('somebody who follows both: nothing they read turns unread, and what only the old copy had keeps its state', async () => {
        const { from, into } = await twoCopies(['a', 'b']);
        // Everything read in the kept copy, by its cutoff; one article marked unread, and one opened, in the other.
        const reader = await follower(into, AFTER);

        await follower(from, BETWEEN, reader);
        await mark(reader, from, 'a', false);

        const only = (title: string, firstSeenAt: Date) => ({ feedId: from, guid: title, title, summary: '', contentHtml: '', hasFullContent: false, contentHash: 'h', firstSeenAt });

        await testDb.db.insert(items).values([only('old, read', EARLIER), only('old, unread', LATER)]);
        await redirectStored(from, FROM, INTO);

        expect(await readsOf(reader)).toEqual({ a: true, b: true, 'old, read': true, 'old, unread': false });
    });

    test('somebody who follows both and opened an article in the old copy has read it', async () => {
        const { from, into } = await twoCopies(['a', 'b']);
        const reader = await follower(into, null);

        await follower(from, null, reader);
        await mark(reader, from, 'a', true);
        await redirectStored(from, FROM, INTO);

        expect(await readsOf(reader)).toEqual({ a: true, b: false });
    });

    test('an article the kept copy stored first doesn\'t turn read for somebody who hadn\'t read it', async () => {
        const from = await newFeed(testDb.db, { url: FROM });
        const into = await newFeed(testDb.db, { url: INTO });

        await testDb.db.insert(items).values([
            { feedId: from, guid: 'a', title: 'a', summary: '', contentHtml: '', hasFullContent: false, contentHash: 'h', firstSeenAt: LATER },
            { feedId: into, guid: 'a', title: 'a', summary: '', contentHtml: '', hasFullContent: false, contentHash: 'h', firstSeenAt: EARLIER },
        ]);

        const reader = await follower(from, BETWEEN);

        await redirectStored(from, FROM, INTO);
        expect(await readsOf(reader)).toEqual({ a: false });
    });

    test('a merge that changes nobody\'s view writes no marks', async () => {
        const { from } = await twoCopies(['a', 'b']);

        await follower(from, AFTER);
        await redirectStored(from, FROM, INTO);

        expect(await testDb.db.$count(itemReadStates)).toBe(0);
    });
});
