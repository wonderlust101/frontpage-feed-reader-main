// listCategories against an in-memory Postgres (PGlite): the reader's categories in order, with the same unread counts as
// GET /api/items/counts.

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { sql } from 'drizzle-orm';
import { itemReadStates, items, subscriptions } from '../../../src/db/schema';
import { listCategories } from '../../../src/modules/categories/categories.list';
import { createCategory, reorderCategories } from '../../../src/modules/categories/categories.service';
import { countItems } from '../../../src/modules/items/items.service';
import { createTestDb } from '../../helpers/test-db';
import { newFeed, newUser } from '../../helpers/factories';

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

// Subscribes `userId` to a new feed in `categoryId` with `unread` unread items, plus one item the reader marked read.
async function followFeedWithUnread(userId: string, categoryId: string | null, unread: number): Promise<void> {
    const feedId = await newFeed(testDb.db);
    const readItemId = crypto.randomUUID();
    const itemIds = [readItemId, ...Array.from({ length: unread }, () => crypto.randomUUID())];

    await testDb.db.insert(subscriptions).values({ userId, feedId, categoryId });
    await testDb.db.insert(items).values(
        itemIds.map((id) => ({
            id,
            feedId,
            guid: id,
            title: 'Item',
            summary: '',
            contentHtml: '',
            hasFullContent: false,
            contentHash: 'hash',
        })),
    );
    await testDb.db.insert(itemReadStates).values({ userId, itemId: readItemId, isRead: true });
}

describe('listCategories', () => {
    test('lists categories in sidebar order with their unread counts, zeros included', async () => {
        const reader = await newUser(testDb.db);
        const design = await createCategory(testDb.db, reader, { name: 'Design', color: 'sky' });
        const empty = await createCategory(testDb.db, reader, { name: 'Empty' });

        await reorderCategories(testDb.db, reader, [empty.id, design.id]);
        await followFeedWithUnread(reader, design.id, 3);
        await followFeedWithUnread(reader, design.id, 1);

        expect(await listCategories(testDb.db, reader)).toEqual({
            categories: [
                { ...empty, position: 0, unread: 0 },
                { ...design, position: 1, unread: 4 },
            ],
            uncategorized: null,
            feeds: expect.arrayContaining([expect.objectContaining({ unread: 3 }), expect.objectContaining({ unread: 1 })]),
            unreadTotal: 4,
            // Each feed also has one read item.
            itemTotal: 6,
        });
    });

    test('includes Uncategorized only when a feed has no category', async () => {
        const reader = await newUser(testDb.db);

        expect((await listCategories(testDb.db, reader)).uncategorized).toBeNull();

        await followFeedWithUnread(reader, null, 2);

        expect(await listCategories(testDb.db, reader)).toEqual({
            categories: [],
            uncategorized: { unread: 2 },
            feeds: [expect.objectContaining({ unread: 2 })],
            unreadTotal: 2,
            itemTotal: 3,
        });
    });

    test('counts match GET /api/items/counts for the same reader', async () => {
        const reader = await newUser(testDb.db);
        const design = await createCategory(testDb.db, reader, { name: 'Design' });

        await followFeedWithUnread(reader, design.id, 2);
        await followFeedWithUnread(reader, null, 5);

        const list = await listCategories(testDb.db, reader);
        const counts = await countItems(testDb.db, reader);
        const listed: { categoryId: string | null; unread: number }[] = list.categories.map(({ id, unread }) => ({ categoryId: id, unread }));
        const counted = counts.categories.filter((count) => count.categoryId !== null).map(({ categoryId, unread }) => ({ categoryId, unread }));

        expect(list.unreadTotal).toBe(counts.total.unread);
        expect(list.itemTotal).toBe(counts.total.items);
        expect(listed).toEqual(counted);
        // Each followed feed's unread count, the same as GET /api/items/counts has; together they make the total.
        expect(list.feeds).toEqual(counts.feeds.map(({ feedId, unread }) => ({ feedId, unread })));
        expect(list.feeds.reduce((total, count) => total + count.unread, 0)).toBe(list.unreadTotal);
        expect(list.uncategorized?.unread).toBe(counts.categories.find((count) => count.categoryId === null)?.unread);
    });

    test("never shows another reader's categories or counts", async () => {
        const stranger = await newUser(testDb.db);
        const theirs = await createCategory(testDb.db, stranger, { name: 'Theirs' });

        await followFeedWithUnread(stranger, theirs.id, 3);

        expect(await listCategories(testDb.db, await newUser(testDb.db))).toEqual({
            categories: [],
            uncategorized: null,
            feeds: [],
            unreadTotal: 0,
            itemTotal: 0,
        });
    });
});
