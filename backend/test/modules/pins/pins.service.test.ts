// The pins service against an in-memory Postgres (PGlite): one pinned list across categories and feeds, only the
// reader's own rows, and every write all or nothing.

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { and, eq, isNotNull, sql } from 'drizzle-orm';
import { MAX_PINS, type PinTarget } from '@frontpage/shared';
import { categories, subscriptions } from '../../../src/db/schema';
import { pinTargets, reorderPins, unpinTargets } from '../../../src/modules/pins/pins.service';
import { createTestDb } from '../../helpers/test-db';
import { httpErrorFrom } from '../../helpers/errors';
import { newCategory, newFeed, newUser, uniqueSlug } from '../../helpers/factories';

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

function category(id: string): PinTarget {
    return { type: 'category', id };
}

function feed(id: string): PinTarget {
    return { type: 'feed', id };
}

// Follows a new feed; returns the subscription id (what a feed pin names).
async function follow(userId: string): Promise<string> {
    const [row] = await testDb.db
        .insert(subscriptions)
        .values({ userId, feedId: await newFeed(testDb.db), slug: uniqueSlug() })
        .returning({ id: subscriptions.id });

    return row!.id;
}

// What the reader has pinned, as the sidebar orders it: position, then type, then id.
async function pinnedOf(userId: string): Promise<(PinTarget & { pinPosition: number })[]> {
    const pinnedCategories = await testDb.db
        .select({ id: categories.id, pinPosition: sql<number>`${categories.pinPosition}` })
        .from(categories)
        .where(and(eq(categories.userId, userId), isNotNull(categories.pinPosition)));
    const pinnedFeeds = await testDb.db
        .select({ id: subscriptions.id, pinPosition: sql<number>`${subscriptions.pinPosition}` })
        .from(subscriptions)
        .where(and(eq(subscriptions.userId, userId), isNotNull(subscriptions.pinPosition)));
    const pins = [...pinnedCategories.map((row) => ({ type: 'category' as const, ...row })), ...pinnedFeeds.map((row) => ({ type: 'feed' as const, ...row }))];

    return pins.sort((a, b) => a.pinPosition - b.pinPosition || a.type.localeCompare(b.type) || a.id.localeCompare(b.id));
}

// Two tabs at once would give two pins one place. The lock itself needs two connections; that it is taken first shows here.
test.each([
    ['pinning', pinTargets],
    ['unpinning', unpinTargets],
    ['reordering', reorderPins],
])('%s takes the reader’s pin lock before anything else', async (_name, change) => {
    const reader = await newUser(testDb.db);
    const design = await newCategory(testDb.db, reader, 'Design');

    await pinTargets(testDb.db, reader, [category(design)]);
    testDb.queries.length = 0;
    await change(testDb.db, reader, [category(design)]);

    expect(testDb.queries[0]).toEndWith(`-- pins:${reader}`);
});

describe('pinTargets', () => {
    test('pins categories and feeds after the last pin, in the order sent', async () => {
        const reader = await newUser(testDb.db);
        const design = await newCategory(testDb.db, reader, 'Design');
        const news = await newCategory(testDb.db, reader, 'News', 1);
        const blog = await follow(reader);

        await pinTargets(testDb.db, reader, [feed(blog), category(design)]);
        await pinTargets(testDb.db, reader, [category(news)]);

        expect(await pinnedOf(reader)).toEqual([
            { ...feed(blog), pinPosition: 0 },
            { ...category(design), pinPosition: 1 },
            { ...category(news), pinPosition: 2 },
        ]);
    });

    test('is safe to repeat: a target already pinned keeps its place', async () => {
        const reader = await newUser(testDb.db);
        const design = await newCategory(testDb.db, reader, 'Design');
        const blog = await follow(reader);

        await pinTargets(testDb.db, reader, [category(design), feed(blog)]);
        await pinTargets(testDb.db, reader, [feed(blog), category(design)]);

        expect(await pinnedOf(reader)).toEqual([
            { ...category(design), pinPosition: 0 },
            { ...feed(blog), pinPosition: 1 },
        ]);
    });

    test("another reader's category or feed → 404, and nothing is pinned", async () => {
        const reader = await newUser(testDb.db);
        const stranger = await newUser(testDb.db);
        const mine = await newCategory(testDb.db, reader, 'Mine');
        const theirFeed = await follow(stranger);
        const theirCategory = await newCategory(testDb.db, stranger, 'Theirs');

        expect(await httpErrorFrom(pinTargets(testDb.db, reader, [category(mine), feed(theirFeed)]))).toMatchObject({ status: 404, code: 'subscription_not_found' });
        expect(await httpErrorFrom(pinTargets(testDb.db, reader, [category(mine), category(theirCategory)]))).toMatchObject({ status: 404, code: 'category_not_found' });
        // With both missing, the category is reported: categories are checked first.
        expect(await httpErrorFrom(pinTargets(testDb.db, reader, [feed(theirFeed), category(theirCategory)]))).toMatchObject({ status: 404, code: 'category_not_found' });

        expect(await pinnedOf(reader)).toEqual([]);
        expect(await pinnedOf(stranger)).toEqual([]);
    });

    test(`stops at ${MAX_PINS} pins in all: one more → 409, and nothing changes`, async () => {
        const reader = await newUser(testDb.db);
        const feeds = await Promise.all(Array.from({ length: MAX_PINS }, () => follow(reader)));
        const design = await newCategory(testDb.db, reader, 'Design');

        await pinTargets(testDb.db, reader, feeds.map(feed));

        expect(await httpErrorFrom(pinTargets(testDb.db, reader, [category(design)]))).toMatchObject({ status: 409, code: 'pin_limit_reached' });
        expect(await pinnedOf(reader)).toHaveLength(MAX_PINS);
        // Repeating pins that are already there doesn't count toward the limit.
        await pinTargets(testDb.db, reader, [feed(feeds[0]!)]);
    });
});

describe('unpinTargets', () => {
    test('unpins only what is sent, and is safe to repeat', async () => {
        const reader = await newUser(testDb.db);
        const design = await newCategory(testDb.db, reader, 'Design');
        const blog = await follow(reader);

        await pinTargets(testDb.db, reader, [category(design), feed(blog)]);
        await unpinTargets(testDb.db, reader, [category(design)]);
        await unpinTargets(testDb.db, reader, [category(design)]);

        expect(await pinnedOf(reader)).toEqual([{ ...feed(blog), pinPosition: 1 }]);
    });

    test("another reader's pin → 404, and theirs and mine stay pinned", async () => {
        const reader = await newUser(testDb.db);
        const stranger = await newUser(testDb.db);
        const mine = await follow(reader);
        const theirs = await follow(stranger);

        await pinTargets(testDb.db, reader, [feed(mine)]);
        await pinTargets(testDb.db, stranger, [feed(theirs)]);

        expect(await httpErrorFrom(unpinTargets(testDb.db, reader, [feed(mine), feed(theirs)]))).toMatchObject({ status: 404, code: 'subscription_not_found' });
        expect(await pinnedOf(reader)).toEqual([{ ...feed(mine), pinPosition: 0 }]);
        expect(await pinnedOf(stranger)).toEqual([{ ...feed(theirs), pinPosition: 0 }]);
    });
});

describe('reorderPins', () => {
    test('puts the pins in the order sent, numbered from 0', async () => {
        const reader = await newUser(testDb.db);
        const design = await newCategory(testDb.db, reader, 'Design');
        const blog = await follow(reader);
        const news = await follow(reader);

        await pinTargets(testDb.db, reader, [category(design), feed(blog), feed(news)]);
        await unpinTargets(testDb.db, reader, [feed(blog)]);
        await reorderPins(testDb.db, reader, [feed(news), category(design)]);

        expect(await pinnedOf(reader)).toEqual([
            { ...feed(news), pinPosition: 0 },
            { ...category(design), pinPosition: 1 },
        ]);
    });

    test('a list that is not exactly what is pinned (another tab changed it) → 409, and the order stays', async () => {
        const reader = await newUser(testDb.db);
        const design = await newCategory(testDb.db, reader, 'Design');
        const blog = await follow(reader);
        const unpinned = await follow(reader);

        await pinTargets(testDb.db, reader, [category(design), feed(blog)]);

        const stale = [[feed(blog)], [feed(blog), category(design), feed(unpinned)], [feed(blog), feed(unpinned)]];

        for (const order of stale) {
            expect(await httpErrorFrom(reorderPins(testDb.db, reader, order))).toMatchObject({ status: 409, code: 'pins_changed' });
        }

        expect(await pinnedOf(reader)).toEqual([
            { ...category(design), pinPosition: 0 },
            { ...feed(blog), pinPosition: 1 },
        ]);
    });
});

describe('a pin lives on its row', () => {
    test('unfollowing a pinned feed or deleting a pinned category unpins it', async () => {
        const reader = await newUser(testDb.db);
        const design = await newCategory(testDb.db, reader, 'Design');
        const blog = await follow(reader);
        const kept = await follow(reader);

        await pinTargets(testDb.db, reader, [category(design), feed(blog), feed(kept)]);
        await testDb.db.delete(subscriptions).where(eq(subscriptions.id, blog));
        await testDb.db.delete(categories).where(eq(categories.id, design));

        expect(await pinnedOf(reader)).toEqual([{ ...feed(kept), pinPosition: 2 }]);
    });
});
