// The categories service against an in-memory Postgres (PGlite): a reader may only use and change their own categories,
// and the list's unread counts match GET /api/items/counts.

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { MAX_CATEGORIES, MAX_PINS, MAX_UNDO_ENTRIES, type CategoryColor, type CategoryUndo } from '@frontpage/shared';
import { categories, feeds, itemReadStates, items, subscriptions } from '../../../src/db/schema';
import {
    createCategory,
    deleteCategories,
    ensureCategories,
    getCategory,
    listCategories,
    reorderCategories,
    restoreCategories,
    updateCategory,
} from '../../../src/modules/categories/categories.service';
import { countItems } from '../../../src/modules/items/items.queries';
import { pinTargets, reorderPins } from '../../../src/modules/pins/pins.service';
import { createTestDb } from '../../helpers/test-db';
import { httpErrorFrom } from '../../helpers/errors';
import { SAMPLE_UUID, newCategory, newFeed, newUser, uniqueSlug } from '../../helpers/factories';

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

// The reader's category names in sidebar order.
async function namesInOrder(userId: string): Promise<string[]> {
    const rows = await testDb.db
        .select({ name: categories.name })
        .from(categories)
        .where(eq(categories.userId, userId))
        .orderBy(asc(categories.position), asc(categories.id));

    return rows.map((row) => row.name);
}

// Subscribes `userId` to a new feed, in `categoryId` (null = Uncategorized); returns the feed id.
async function followNewFeed(userId: string, categoryId: string | null): Promise<string> {
    const feedId = await newFeed(testDb.db);

    await testDb.db.insert(subscriptions).values({ slug: uniqueSlug(), userId, feedId, categoryId });

    return feedId;
}

async function categoryOf(userId: string, feedId: string): Promise<string | null | undefined> {
    const [row] = await testDb.db
        .select({ categoryId: subscriptions.categoryId })
        .from(subscriptions)
        .where(and(eq(subscriptions.userId, userId), eq(subscriptions.feedId, feedId)));

    return row?.categoryId;
}

// Gives the reader `count` categories named "C0", "C1", … in one insert.
async function fillCategories(userId: string, count: number): Promise<void> {
    await testDb.db.insert(categories).values(Array.from({ length: count }, (_, position) => ({ userId, name: `C${position}`, slug: uniqueSlug(), position })));
}

// Subscribes `userId` to a new feed in `categoryId` with `unread` unread items, plus one item the reader marked read.
async function followFeedWithUnread(userId: string, categoryId: string | null, unread: number): Promise<void> {
    const feedId = await newFeed(testDb.db);
    const readItemId = crypto.randomUUID();
    const itemIds = [readItemId, ...Array.from({ length: unread }, () => crypto.randomUUID())];

    await testDb.db.insert(subscriptions).values({ slug: uniqueSlug(), userId, feedId, categoryId });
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

describe('getCategory', () => {
    test("returns the reader's own category, without counts", async () => {
        const reader = await newUser(testDb.db);
        const created = await createCategory(testDb.db, reader, { name: 'Design', color: 'coral' });

        expect(await getCategory(testDb.db, reader, { id: created.id })).toEqual(created);
    });

    test("another reader's category → 404 category_not_found, as if it didn't exist", async () => {
        const owner = await newUser(testDb.db);
        const categoryId = await newCategory(testDb.db, owner);

        const err = await httpErrorFrom(getCategory(testDb.db, await newUser(testDb.db), { id: categoryId }));

        expect(err.status).toBe(404);
        expect(err.code).toBe('category_not_found');
    });

    test('a missing category → 404 category_not_found', async () => {
        const err = await httpErrorFrom(getCategory(testDb.db, await newUser(testDb.db), { id: SAMPLE_UUID }));

        expect(err.status).toBe(404);
        expect(err.code).toBe('category_not_found');
    });
});

describe('createCategory', () => {
    test('adds each new category at the end, with No color unless one is given', async () => {
        const reader = await newUser(testDb.db);

        const design = await createCategory(testDb.db, reader, { name: 'Design' });
        const dev = await createCategory(testDb.db, reader, { name: 'Dev', color: 'sky' });

        expect(design).toMatchObject({ name: 'Design', color: null, position: 0 });
        expect(dev).toMatchObject({ name: 'Dev', color: 'sky', position: 1 });
        expect([design.layout, dev.layout]).toEqual([null, null]);
    });

    test('a name the reader already has, in any case → 409 category_name_taken', async () => {
        const reader = await newUser(testDb.db);

        await createCategory(testDb.db, reader, { name: 'Design' });

        expect(await httpErrorFrom(createCategory(testDb.db, reader, { name: 'design' }))).toMatchObject({ status: 409, code: 'category_name_taken' });
    });

    test("another reader's names don't count", async () => {
        await createCategory(testDb.db, await newUser(testDb.db), { name: 'Design' });

        expect(await createCategory(testDb.db, await newUser(testDb.db), { name: 'Design' })).toMatchObject({ name: 'Design', position: 0 });
    });

    test('one more than MAX_CATEGORIES → 409 category_limit_reached', async () => {
        const reader = await newUser(testDb.db);

        await fillCategories(reader, MAX_CATEGORIES);

        expect(await httpErrorFrom(createCategory(testDb.db, reader, { name: 'One more' }))).toMatchObject({ status: 409, code: 'category_limit_reached' });
    });

    test('several created at once near the limit → one fits, the others are refused', async () => {
        const reader = await newUser(testDb.db);

        await fillCategories(reader, MAX_CATEGORIES - 1);

        const results = await Promise.allSettled(['A', 'B', 'C'].map((name) => createCategory(testDb.db, reader, { name })));

        expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected', 'rejected']);
        expect(await namesInOrder(reader)).toHaveLength(MAX_CATEGORIES);
    });
});

describe('ensureCategories', () => {
    const SCIENCE = { name: 'Science', color: 'aqua' } as const;
    const DESIGN = { name: 'Design', color: 'rose' } as const;

    // ensureCategories in a transaction of its own.
    function ensure(userId: string, wanted: { name: string; color: CategoryColor }[]) {
        return testDb.db.transaction((tx) => ensureCategories(tx, userId, wanted));
    }

    test("reuses the reader's own in any case, and leaves its spelling and color alone", async () => {
        const reader = await newUser(testDb.db);
        const own = await createCategory(testDb.db, reader, { name: 'science', color: 'lemon' });

        expect(await ensure(reader, [SCIENCE])).toEqual([{ id: own.id, name: 'science', isNew: false }]);
        expect(await getCategory(testDb.db, reader, { id: own.id })).toEqual(own);
    });

    test('adds the missing ones at the end in the order asked, and answers in that order', async () => {
        const reader = await newUser(testDb.db);

        await createCategory(testDb.db, reader, { name: 'Mine' });

        const design = await createCategory(testDb.db, reader, { name: 'Design' });
        const ensured = await ensure(reader, [{ name: 'Travel', color: 'rose' }, DESIGN, SCIENCE, { name: 'Business', color: 'lilac' }]);

        expect(ensured.map(({ name, isNew }) => [name, isNew])).toEqual([['Travel', true], ['Design', false], ['Science', true], ['Business', true]]);
        expect(ensured[1]?.id).toBe(design.id);
        expect(await namesInOrder(reader)).toEqual(['Mine', 'Design', 'Travel', 'Science', 'Business']);
        expect(await getCategory(testDb.db, reader, { id: ensured[2]!.id })).toMatchObject({ name: 'Science', slug: 'science', color: 'aqua', position: 3 });
    });

    test('a slug already taken gets the next free one, also between two new ones', async () => {
        const reader = await newUser(testDb.db);

        await createCategory(testDb.db, reader, { name: 'Science!' });

        const ensured = await ensure(reader, [SCIENCE, { name: 'C++', color: 'sky' }, { name: 'C#', color: 'sky' }]);
        const slugs = await Promise.all(ensured.map(async ({ id }) => (await getCategory(testDb.db, reader, { id })).slug));

        expect(slugs).toEqual(['science-2', 'c', 'c-2']);
    });

    test("another reader's category is neither used nor counted", async () => {
        const [reader, other] = [await newUser(testDb.db), await newUser(testDb.db)];

        await createCategory(testDb.db, other, { name: 'Science' });

        expect(await ensure(reader, [SCIENCE])).toMatchObject([{ name: 'Science', isNew: true }]);
        expect(await namesInOrder(other)).toEqual(['Science']);
    });

    test('at MAX_CATEGORIES → 409 category_limit_reached and none is added; one they have already still works', async () => {
        const reader = await newUser(testDb.db);

        await fillCategories(reader, MAX_CATEGORIES - 1);
        await ensure(reader, [SCIENCE]);

        expect(await httpErrorFrom(ensure(reader, [SCIENCE, DESIGN]))).toMatchObject({ status: 409, code: 'category_limit_reached' });
        expect(await namesInOrder(reader)).toHaveLength(MAX_CATEGORIES);
        expect(await ensure(reader, [SCIENCE])).toMatchObject([{ name: 'Science', isNew: false }]);
    });

    // PGlite runs one transaction after the other; test/live/read-state-race.live.test.ts overlaps them on real Postgres.
    test('two calls at once make one category', async () => {
        const reader = await newUser(testDb.db);
        const [[first], [second]] = await Promise.all([ensure(reader, [SCIENCE]), ensure(reader, [SCIENCE])]);

        expect(second?.id).toBe(first!.id);
        expect([first?.isNew, second?.isNew].sort()).toEqual([false, true]);
        expect(await namesInOrder(reader)).toEqual(['Science']);
    });
});

describe('updateCategory', () => {
    test('renames and recolors, leaving what is not sent alone', async () => {
        const reader = await newUser(testDb.db);
        const { id } = await createCategory(testDb.db, reader, { name: 'Design', color: 'rose' });

        expect(await updateCategory(testDb.db, reader, id, { name: 'UI' })).toEqual({ id, name: 'UI', slug: 'ui', color: 'rose', position: 0, pinPosition: null, layout: null });
        expect(await updateCategory(testDb.db, reader, id, { color: null })).toEqual({ id, name: 'UI', slug: 'ui', color: null, position: 0, pinPosition: null, layout: null });
    });

    test('a category can change the case of its own name', async () => {
        const reader = await newUser(testDb.db);
        const { id } = await createCategory(testDb.db, reader, { name: 'design' });

        expect(await updateCategory(testDb.db, reader, id, { name: 'Design' })).toMatchObject({ name: 'Design' });
    });

    test("another of the reader's names → 409 category_name_taken", async () => {
        const reader = await newUser(testDb.db);

        await createCategory(testDb.db, reader, { name: 'Design' });

        const { id } = await createCategory(testDb.db, reader, { name: 'Dev' });

        expect(await httpErrorFrom(updateCategory(testDb.db, reader, id, { name: 'DESIGN' }))).toMatchObject({ status: 409, code: 'category_name_taken' });
    });

    test("another reader's category → 404 category_not_found, and it is unchanged", async () => {
        const owner = await newUser(testDb.db);
        const { id } = await createCategory(testDb.db, owner, { name: 'Design' });

        expect(await httpErrorFrom(updateCategory(testDb.db, await newUser(testDb.db), id, { name: 'Mine' }))).toMatchObject({
            status: 404,
            code: 'category_not_found',
        });
        expect(await namesInOrder(owner)).toEqual(['Design']);
    });
});

describe('category slugs', () => {
    test('come from the name; a clash with one of the reader\'s gets -2', async () => {
        const reader = await newUser(testDb.db);

        expect((await createCategory(testDb.db, reader, { name: 'Tech News' })).slug).toBe('tech-news');
        expect((await createCategory(testDb.db, reader, { name: 'C++' })).slug).toBe('c');
        expect((await createCategory(testDb.db, reader, { name: 'C#' })).slug).toBe('c-2');
    });

    test('"uncategorized" stays the Uncategorized page\'s', async () => {
        const reader = await newUser(testDb.db);

        expect((await createCategory(testDb.db, reader, { name: 'Uncategorized' })).slug).toBe('uncategorized-2');
    });

    test("another reader's slugs don't count", async () => {
        const [reader, other] = [await newUser(testDb.db), await newUser(testDb.db)];

        await createCategory(testDb.db, other, { name: 'Design' });

        expect((await createCategory(testDb.db, reader, { name: 'Design' })).slug).toBe('design');
    });

    test('a rename follows the new name; a new case or a colour alone keeps it', async () => {
        const reader = await newUser(testDb.db);
        const tech = await createCategory(testDb.db, reader, { name: 'Tech' });

        expect((await updateCategory(testDb.db, reader, tech.id, { name: 'TECH' })).slug).toBe('tech');
        expect((await updateCategory(testDb.db, reader, tech.id, { color: 'sky' })).slug).toBe('tech');
        expect((await updateCategory(testDb.db, reader, tech.id, { name: 'Design' })).slug).toBe('design');
    });

    test('a restore takes its old slug back when it is free', async () => {
        const reader = await newUser(testDb.db);
        const tech = await createCategory(testDb.db, reader, { name: 'Tech' });
        const { undo } = await deleteCategories(testDb.db, reader, [tech.id]);

        expect((await restoreCategories(testDb.db, reader, undo!)).categories[0]?.slug).toBe('tech');
    });

    test('a forged undo with a UUID-shaped slug gets the slug its name gives: an address that holds a UUID is read as an id', async () => {
        const reader = await newUser(testDb.db);
        const tech = await createCategory(testDb.db, reader, { name: 'Tech' });
        const { undo } = await deleteCategories(testDb.db, reader, [tech.id]);
        const forged = { deleted: undo!.deleted.map((entry) => ({ ...entry, category: { ...entry.category, slug: '5d0e2b1c-7f3a-4e8d-9c6b-2a1f0e9d8c7b' } })) };

        expect((await restoreCategories(testDb.db, reader, forged)).categories[0]?.slug).toBe('tech');
    });

    test('a restore whose slug was taken since gets the next free one, not name_taken', async () => {
        const reader = await newUser(testDb.db);
        const tech = await createCategory(testDb.db, reader, { name: 'Tech' });
        const { undo } = await deleteCategories(testDb.db, reader, [tech.id]);

        await createCategory(testDb.db, reader, { name: 'Tech!' });

        expect(await restoreCategories(testDb.db, reader, undo!)).toMatchObject({ categories: [{ id: tech.id, slug: 'tech-2' }], failed: [] });
    });
});

describe('category layout', () => {
    test('is set and cleared by updateCategory, and read back by listCategories', async () => {
        const reader = await newUser(testDb.db);
        const { id } = await createCategory(testDb.db, reader, { name: 'Design' });

        expect((await updateCategory(testDb.db, reader, id, { layout: 'media' })).layout).toBe('media');
        expect((await listCategories(testDb.db, reader)).categories[0]?.layout).toBe('media');
        expect((await updateCategory(testDb.db, reader, id, { layout: null })).layout).toBeNull();
        expect((await listCategories(testDb.db, reader)).categories[0]?.layout).toBeNull();
    });

    test('survives delete and restore (H32)', async () => {
        const reader = await newUser(testDb.db);
        const { id } = await createCategory(testDb.db, reader, { name: 'Design' });

        await updateCategory(testDb.db, reader, id, { layout: 'cards' });

        const { undo } = await deleteCategories(testDb.db, reader, [id]);
        const restored = await restoreCategories(testDb.db, reader, undo!);

        expect(restored.categories[0]?.layout).toBe('cards');
    });
});

describe('reorderCategories', () => {
    test('locks the reader\'s categories in id order, as every other write does, so two writes can\'t deadlock', async () => {
        const reader = await newUser(testDb.db);
        const design = await createCategory(testDb.db, reader, { name: 'Design' });
        const news = await createCategory(testDb.db, reader, { name: 'News' });

        testDb.queries.length = 0;
        await reorderCategories(testDb.db, reader, [news.id, design.id]);

        // PGlite has one connection, so the deadlock itself can't happen here; the order of the locks is what prevents it.
        const locks = testDb.queries.filter((query) => query.includes('from "categories"') && query.includes('for update'));

        expect(locks).toHaveLength(1);
        expect(locks[0]).toContain('order by "categories"."id" for update');
    });

    test('puts the categories in the order given', async () => {
        const reader = await newUser(testDb.db);
        const a = await createCategory(testDb.db, reader, { name: 'A' });
        const b = await createCategory(testDb.db, reader, { name: 'B' });
        const c = await createCategory(testDb.db, reader, { name: 'C' });

        await reorderCategories(testDb.db, reader, [c.id, a.id, b.id]);

        expect(await namesInOrder(reader)).toEqual(['C', 'A', 'B']);
    });

    test.each([
        ['one of them is missing', 'missing'],
        ["another reader's category is included", 'foreign'],
    ] as const)('%s → 409 categories_changed, and nothing moves', async (_case, mistake) => {
        const reader = await newUser(testDb.db);
        const a = await createCategory(testDb.db, reader, { name: 'A' });
        const b = await createCategory(testDb.db, reader, { name: 'B' });
        const foreign = await createCategory(testDb.db, await newUser(testDb.db), { name: 'X' });
        const ids = mistake === 'missing' ? [b.id] : [b.id, a.id, foreign.id];

        expect(await httpErrorFrom(reorderCategories(testDb.db, reader, ids))).toMatchObject({ status: 409, code: 'categories_changed' });
        expect(await namesInOrder(reader)).toEqual(['A', 'B']);
    });
});

describe('deleteCategories', () => {
    test('moves its feeds to Uncategorized and answers with what undo needs', async () => {
        const reader = await newUser(testDb.db);
        const design = await createCategory(testDb.db, reader, { name: 'Design', color: 'lilac' });
        const first = await followNewFeed(reader, design.id);
        const second = await followNewFeed(reader, design.id);

        const { undo } = await deleteCategories(testDb.db, reader, [design.id]);
        const [entry] = undo?.deleted ?? [];

        expect(entry?.category).toEqual(design);
        expect([...(entry?.feedIds ?? [])].sort()).toEqual([first, second].sort());
        expect(await categoryOf(reader, first)).toBeNull();
        expect(await namesInOrder(reader)).toEqual([]);
    });

    test('deletes several at once; each undo entry lists only its own feeds', async () => {
        const reader = await newUser(testDb.db);
        const design = await createCategory(testDb.db, reader, { name: 'Design' });
        const news = await createCategory(testDb.db, reader, { name: 'News' });

        await createCategory(testDb.db, reader, { name: 'Kept' });

        const designFeed = await followNewFeed(reader, design.id);
        const newsFeed = await followNewFeed(reader, news.id);

        const { undo } = await deleteCategories(testDb.db, reader, [design.id, news.id]);
        const feedsByCategory = new Map(undo?.deleted.map((entry) => [entry.category.name, entry.feedIds]));

        expect(feedsByCategory).toEqual(
            new Map([
                ['Design', [designFeed]],
                ['News', [newsFeed]],
            ]),
        );
        expect(await namesInOrder(reader)).toEqual(['Kept']);
        expect(await categoryOf(reader, newsFeed)).toBeNull();
    });

    test("another reader's category → 404 category_not_found, and it stays", async () => {
        const owner = await newUser(testDb.db);
        const { id } = await createCategory(testDb.db, owner, { name: 'Design' });

        expect(await httpErrorFrom(deleteCategories(testDb.db, await newUser(testDb.db), [id]))).toMatchObject({
            status: 404,
            code: 'category_not_found',
        });
        expect(await namesInOrder(owner)).toEqual(['Design']);
    });

    test("one id among several that isn't the reader's → 404, and none of them is deleted", async () => {
        const reader = await newUser(testDb.db);
        const mine = await createCategory(testDb.db, reader, { name: 'Mine' });
        const feedId = await followNewFeed(reader, mine.id);
        const theirs = await createCategory(testDb.db, await newUser(testDb.db), { name: 'Theirs' });

        expect(await httpErrorFrom(deleteCategories(testDb.db, reader, [mine.id, theirs.id]))).toMatchObject({ status: 404, code: 'category_not_found' });
        expect(await namesInOrder(reader)).toEqual(['Mine']);
        expect(await categoryOf(reader, feedId)).toBe(mine.id);
    });

    test('an id that matches no category → 404, and nothing is deleted', async () => {
        const reader = await newUser(testDb.db);
        const mine = await createCategory(testDb.db, reader, { name: 'Mine' });

        expect(await httpErrorFrom(deleteCategories(testDb.db, reader, [mine.id, SAMPLE_UUID]))).toMatchObject({ status: 404, code: 'category_not_found' });
        expect(await namesInOrder(reader)).toEqual(['Mine']);
    });

    test('more than MAX_UNDO_ENTRIES feeds across the categories: still deleted, but undo is null', async () => {
        const reader = await newUser(testDb.db);
        const big = await createCategory(testDb.db, reader, { name: 'Big' });
        const small = await createCategory(testDb.db, reader, { name: 'Small' });
        const urls = Array.from({ length: MAX_UNDO_ENTRIES + 1 }, (_, n) => ({ url: `https://feeds.example/${n}.xml`, title: 'Feed' }));
        const feedRows = await testDb.db.insert(feeds).values(urls).returning({ id: feeds.id });

        // Neither category alone is over the cap; together they are.
        await testDb.db
            .insert(subscriptions)
            .values(feedRows.map((feed, n) => ({ userId: reader, feedId: feed.id, slug: uniqueSlug(), categoryId: n % 2 === 0 ? big.id : small.id })));

        expect(await deleteCategories(testDb.db, reader, [big.id, small.id])).toEqual({ undo: null });
        expect(await namesInOrder(reader)).toEqual([]);
    });
});

describe('restoreCategories', () => {
    test('takes the pin lock, then the library lock, before it writes, so it can\'t deadlock with a catalogue follow', async () => {
        const reader = await newUser(testDb.db);
        const { id } = await createCategory(testDb.db, reader, { name: 'Design' });

        await pinTargets(testDb.db, reader, [{ type: 'category', id }]);

        const { undo } = await deleteCategories(testDb.db, reader, [id]);

        testDb.queries.length = 0;
        await restoreCategories(testDb.db, reader, undo!);

        // PGlite has one connection, so the deadlock itself can't happen here; test/live/read-state-race.live.test.ts has it.
        const locks = testDb.queries.flatMap((query, index) => (query.includes('pg_advisory_xact_lock') ? [index] : []));

        expect(locks).toHaveLength(2);
        expect(locks[1]).toBeLessThan(testDb.queries.findIndex((query) => query.startsWith('insert into "categories"')));
    });

    // Deletes the middle of A, B, C and returns its undo, with one feed in B.
    async function deleteMiddle(reader: string): Promise<{ undo: CategoryUndo; feedId: string }> {
        await createCategory(testDb.db, reader, { name: 'A' });

        const b = await createCategory(testDb.db, reader, { name: 'B', color: 'aqua' });

        await createCategory(testDb.db, reader, { name: 'C' });

        const feedId = await followNewFeed(reader, b.id);
        const { undo } = await deleteCategories(testDb.db, reader, [b.id]);
        const [entry] = undo?.deleted ?? [];

        if (!entry)
            throw new Error('expected an undo');

        return { undo: entry, feedId };
    }

    // Creates A, B, C, D, then deletes B and D in two separate deletes, as two clicks would; returns both undos.
    async function deleteSecondAndFourth(reader: string): Promise<{ b: CategoryUndo; d: CategoryUndo }> {
        await createCategory(testDb.db, reader, { name: 'A' });

        const second = await createCategory(testDb.db, reader, { name: 'B' });

        await createCategory(testDb.db, reader, { name: 'C' });

        const fourth = await createCategory(testDb.db, reader, { name: 'D' });
        const [b] = (await deleteCategories(testDb.db, reader, [second.id])).undo?.deleted ?? [];
        const [d] = (await deleteCategories(testDb.db, reader, [fourth.id])).undo?.deleted ?? [];

        if (!b || !d)
            throw new Error('expected two undos');

        return { b, d };
    }

    test('puts it back with the same id, place and feeds', async () => {
        const reader = await newUser(testDb.db);
        const { undo, feedId } = await deleteMiddle(reader);

        expect(await restoreCategories(testDb.db, reader, { deleted: [undo] })).toEqual({ categories: [undo.category], failed: [] });
        expect(await namesInOrder(reader)).toEqual(['A', 'B', 'C']);
        expect(await categoryOf(reader, feedId)).toBe(undo.category.id);
    });

    test('a pinned category comes back pinned, in its place among the pins', async () => {
        const reader = await newUser(testDb.db);
        const design = await createCategory(testDb.db, reader, { name: 'Design' });
        const news = await createCategory(testDb.db, reader, { name: 'News' });

        await pinTargets(testDb.db, reader, [{ type: 'category', id: design.id }, { type: 'category', id: news.id }]);

        const [undo] = (await deleteCategories(testDb.db, reader, [design.id])).undo?.deleted ?? [];

        expect(undo?.category.pinPosition).toBe(0);

        await restoreCategories(testDb.db, reader, { deleted: [undo!] });

        expect((await getCategory(testDb.db, reader, { id: design.id })).pinPosition).toBe(0);
        expect((await getCategory(testDb.db, reader, { id: news.id })).pinPosition).toBe(1);
    });

    test('a pinned category whose place was taken since comes back after the last pin, so no two pins share one', async () => {
        const reader = await newUser(testDb.db);
        const a = await createCategory(testDb.db, reader, { name: 'A' });
        const b = await createCategory(testDb.db, reader, { name: 'B' });
        const c = await createCategory(testDb.db, reader, { name: 'C' });

        await pinTargets(testDb.db, reader, [a, b, c].map(({ id }) => ({ type: 'category' as const, id })));

        const { undo } = await deleteCategories(testDb.db, reader, [b.id]);

        // C moves into B's old place (1) before the undo.
        await reorderPins(testDb.db, reader, [a, c].map(({ id }) => ({ type: 'category' as const, id })));
        await restoreCategories(testDb.db, reader, undo!);

        const pinPositions = await Promise.all([a, b, c].map(async ({ id }) => (await getCategory(testDb.db, reader, { id })).pinPosition));

        expect(pinPositions).toEqual([0, 2, 1]);
    });

    test('pinned categories restored together keep their order when their places were taken', async () => {
        const reader = await newUser(testDb.db);
        const created = [];

        for (const name of ['A', 'B', 'C', 'D'])
            created.push(await createCategory(testDb.db, reader, { name }));

        await pinTargets(testDb.db, reader, created.map(({ id }) => ({ type: 'category' as const, id })));

        const [first, second, third, fourth] = created;
        const { undo } = await deleteCategories(testDb.db, reader, [second!.id, third!.id]);

        // D moves into B's old place (1).
        await reorderPins(testDb.db, reader, [first!, fourth!].map(({ id }) => ({ type: 'category' as const, id })));
        await restoreCategories(testDb.db, reader, undo!);

        const pinPositions = await Promise.all(created.map(async ({ id }) => (await getCategory(testDb.db, reader, { id })).pinPosition));

        expect(pinPositions).toEqual([0, 2, 3, 1]);
    });

    test(`a pinned category comes back unpinned when ${MAX_PINS} pins were added since`, async () => {
        const reader = await newUser(testDb.db);
        const design = await createCategory(testDb.db, reader, { name: 'Design' });

        await pinTargets(testDb.db, reader, [{ type: 'category', id: design.id }]);

        const { undo } = await deleteCategories(testDb.db, reader, [design.id]);
        const others = await Promise.all(Array.from({ length: MAX_PINS }, (_, index) => newCategory(testDb.db, reader, `Other ${index}`, index + 1)));

        await pinTargets(
            testDb.db,
            reader,
            others.map((id) => ({ type: 'category', id })),
        );
        await restoreCategories(testDb.db, reader, undo!);

        expect((await getCategory(testDb.db, reader, { id: design.id })).pinPosition).toBeNull();
    });

    test.each([
        ['B first', 'bd'],
        ['D first', 'db'],
    ])('A B C D, B and D deleted, restored in one call (%s) → A B C D', async (_case, order) => {
        const reader = await newUser(testDb.db);
        const { b, d } = await deleteSecondAndFourth(reader);

        await restoreCategories(testDb.db, reader, { deleted: order === 'bd' ? [b, d] : [d, b] });

        expect(await namesInOrder(reader)).toEqual(['A', 'B', 'C', 'D']);
    });

    test('two deletes with a reorder between share a position; restored oldest-first as the toast sends them → A B C D', async () => {
        const reader = await newUser(testDb.db);
        const ids: Record<string, string> = {};

        for (const name of ['A', 'B', 'C', 'D'])
            ids[name] = (await createCategory(testDb.db, reader, { name })).id;

        const [b] = (await deleteCategories(testDb.db, reader, [ids.B!])).undo?.deleted ?? [];

        // Renumbers to A0 C1 D2, so C's undo below says position 1, like B's.
        await reorderCategories(testDb.db, reader, [ids.A!, ids.C!, ids.D!]);

        const [c] = (await deleteCategories(testDb.db, reader, [ids.C!])).undo?.deleted ?? [];

        if (!b || !c)
            throw new Error('expected two undos');

        expect(c.category.position).toBe(b.category.position);

        await restoreCategories(testDb.db, reader, { deleted: [b, c] });

        expect(await namesInOrder(reader)).toEqual(['A', 'B', 'C', 'D']);
    });

    test('answers with the positions the categories end up at, not the ones they were inserted at', async () => {
        const reader = await newUser(testDb.db);
        const { b, d } = await deleteSecondAndFourth(reader);

        const { categories: back } = await restoreCategories(testDb.db, reader, { deleted: [b, d] });
        const stored = await testDb.db
            .select({ id: categories.id, position: categories.position })
            .from(categories)
            .where(inArray(categories.id, [b.category.id, d.category.id]));

        expect(back.map(({ id, position }) => ({ id, position }))).toEqual([...stored].sort((x, y) => x.position - y.position));
    });

    test('a second restore changes nothing and reports them as back', async () => {
        const reader = await newUser(testDb.db);
        const { undo } = await deleteMiddle(reader);

        await restoreCategories(testDb.db, reader, { deleted: [undo] });

        expect(await restoreCategories(testDb.db, reader, { deleted: [undo] })).toEqual({ categories: [undo.category], failed: [] });
        expect(await namesInOrder(reader)).toEqual(['A', 'B', 'C']);
    });

    test('leaves feeds the reader moved or unfollowed since', async () => {
        const reader = await newUser(testDb.db);
        const { undo, feedId } = await deleteMiddle(reader);
        const other = await createCategory(testDb.db, reader, { name: 'Other' });
        const unfollowed = crypto.randomUUID();

        await testDb.db.update(subscriptions).set({ categoryId: other.id }).where(eq(subscriptions.feedId, feedId));
        await restoreCategories(testDb.db, reader, { deleted: [{ ...undo, feedIds: [feedId, unfollowed] }] });

        expect(await categoryOf(reader, feedId)).toBe(other.id);
    });

    test("never moves another reader's feeds", async () => {
        const reader = await newUser(testDb.db);
        const { undo } = await deleteMiddle(reader);
        const stranger = await newUser(testDb.db);
        const strangersFeed = await followNewFeed(stranger, null);

        await restoreCategories(testDb.db, reader, { deleted: [{ ...undo, feedIds: [strangersFeed] }] });

        expect(await categoryOf(stranger, strangersFeed)).toBeNull();
    });

    test('an id another reader has → listed as category_exists, and that category is untouched', async () => {
        const owner = await newUser(testDb.db);
        const theirs = await createCategory(testDb.db, owner, { name: 'Theirs' });
        const reader = await newUser(testDb.db);

        expect(await restoreCategories(testDb.db, reader, { deleted: [{ category: { ...theirs, name: 'Mine' }, feedIds: [] }] })).toEqual({
            categories: [],
            failed: [{ id: theirs.id, code: 'category_exists' }],
        });
        expect(await namesInOrder(owner)).toEqual(['Theirs']);
        expect(await namesInOrder(reader)).toEqual([]);
    });

    test('a name taken since → that one is listed as category_name_taken, and the others come back', async () => {
        const reader = await newUser(testDb.db);
        const { b, d } = await deleteSecondAndFourth(reader);

        await createCategory(testDb.db, reader, { name: 'b' });

        expect(await restoreCategories(testDb.db, reader, { deleted: [b, d] })).toMatchObject({
            categories: [{ id: d.category.id }],
            failed: [{ id: b.category.id, code: 'category_name_taken' }],
        });
        expect(await namesInOrder(reader)).toEqual(['A', 'C', 'D', 'b']);
    });

    test('past MAX_CATEGORIES → 409 category_limit_reached, and none of them comes back', async () => {
        const reader = await newUser(testDb.db);
        const { b, d } = await deleteSecondAndFourth(reader);

        await fillCategories(reader, MAX_CATEGORIES - 3);

        expect(await httpErrorFrom(restoreCategories(testDb.db, reader, { deleted: [b, d] }))).toMatchObject({
            status: 409,
            code: 'category_limit_reached',
        });
        expect(await testDb.db.$count(categories, eq(categories.userId, reader))).toBe(MAX_CATEGORIES - 1);
    });
});
