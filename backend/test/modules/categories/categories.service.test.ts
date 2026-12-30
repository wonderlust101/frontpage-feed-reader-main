// The categories service against an in-memory Postgres (PGlite): a reader may only use and change their own categories,
// and the list's unread counts match GET /api/items/counts.

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { asc, eq, sql } from 'drizzle-orm';
import { MAX_CATEGORIES, type CategoryColor } from '@frontpage/shared';
import { categories, itemReadStates, items, subscriptions } from '../../../src/db/schema';
import { deleteCategories, restoreCategories } from '../../../src/modules/categories/categories.batch';
import {
    createCategory,
    ensureCategories,
    getCategory,
    listCategories,
    reorderCategories,
    updateCategory,
} from '../../../src/modules/categories/categories.service';
import { countItems } from '../../../src/modules/items/items.queries';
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
            counts: expect.objectContaining({ total: { items: 6, unread: 4 } }),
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
            counts: expect.objectContaining({ total: { items: 3, unread: 2 } }),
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
        // The whole answer of that route comes along, so the site needs no second request for it.
        expect(list.counts).toEqual(counts);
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
            counts: { total: { items: 0, unread: 0 }, categories: [], feeds: [] },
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
