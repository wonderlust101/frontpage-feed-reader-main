// The categories service against an in-memory Postgres (PGlite): a reader may only use and change their own categories.

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { and, asc, eq, sql } from 'drizzle-orm';
import { MAX_CATEGORIES, MAX_UNDO_ENTRIES, type CategoryUndo } from '@frontpage/shared';
import { categories, feeds, subscriptions } from '../../../src/db/schema';
import { HttpError } from '../../../src/errors';
import {
    assertOwnCategory,
    createCategory,
    deleteCategory,
    getCategory,
    reorderCategories,
    restoreCategory,
    updateCategory,
} from '../../../src/modules/categories/categories.service';
import { createTestDb } from '../../helpers/test-db';
import { httpErrorFrom } from '../../helpers/errors';
import { SAMPLE_UUID, newCategory, newFeed, newUser } from '../../helpers/factories';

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

    await testDb.db.insert(subscriptions).values({ userId, feedId, categoryId });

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
    await testDb.db.insert(categories).values(Array.from({ length: count }, (_, position) => ({ userId, name: `C${position}`, position })));
}

describe('getCategory', () => {
    test("returns the reader's own category, without counts", async () => {
        const reader = await newUser(testDb.db);
        const created = await createCategory(testDb.db, reader, { name: 'Design', color: 'coral' });

        expect(await getCategory(testDb.db, reader, created.id)).toEqual(created);
    });

    test("another reader's category → 404 category_not_found, as if it didn't exist", async () => {
        const owner = await newUser(testDb.db);
        const categoryId = await newCategory(testDb.db, owner);

        const err = await httpErrorFrom(getCategory(testDb.db, await newUser(testDb.db), categoryId));

        expect(err.status).toBe(404);
        expect(err.code).toBe('category_not_found');
    });

    test('a missing category → 404 category_not_found', async () => {
        const err = await httpErrorFrom(getCategory(testDb.db, await newUser(testDb.db), SAMPLE_UUID));

        expect(err.status).toBe(404);
        expect(err.code).toBe('category_not_found');
    });
});

describe('assertOwnCategory', () => {
    test("passes for the reader's own category", async () => {
        const reader = await newUser(testDb.db);
        const categoryId = await newCategory(testDb.db, reader);

        expect(await assertOwnCategory(testDb.db, reader, categoryId)).toBeUndefined();
    });

    test("another reader's category → 404 category_not_found", async () => {
        const owner = await newUser(testDb.db);
        const categoryId = await newCategory(testDb.db, owner);

        const err = await assertOwnCategory(testDb.db, await newUser(testDb.db), categoryId).catch((thrown: unknown) => thrown);

        expect(err).toBeInstanceOf(HttpError);
        expect(err).toMatchObject({ status: 404, code: 'category_not_found' });
    });

    test('a category that does not exist → 404 category_not_found', async () => {
        const err = await assertOwnCategory(testDb.db, await newUser(testDb.db), SAMPLE_UUID).catch((thrown: unknown) => thrown);

        expect(err).toMatchObject({ status: 404, code: 'category_not_found' });
    });
});

describe('createCategory', () => {
    test('adds each new category at the end, with No color unless one is given', async () => {
        const reader = await newUser(testDb.db);

        const design = await createCategory(testDb.db, reader, { name: 'Design' });
        const dev = await createCategory(testDb.db, reader, { name: 'Dev', color: 'sky' });

        expect(design).toMatchObject({ name: 'Design', color: null, position: 0 });
        expect(dev).toMatchObject({ name: 'Dev', color: 'sky', position: 1 });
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
});

describe('updateCategory', () => {
    test('renames and recolors, leaving what is not sent alone', async () => {
        const reader = await newUser(testDb.db);
        const { id } = await createCategory(testDb.db, reader, { name: 'Design', color: 'rose' });

        expect(await updateCategory(testDb.db, reader, id, { name: 'UI' })).toEqual({ id, name: 'UI', color: 'rose', position: 0 });
        expect(await updateCategory(testDb.db, reader, id, { color: null })).toEqual({ id, name: 'UI', color: null, position: 0 });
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

describe('reorderCategories', () => {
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

describe('deleteCategory', () => {
    test('moves its feeds to Uncategorized and answers with what undo needs', async () => {
        const reader = await newUser(testDb.db);
        const design = await createCategory(testDb.db, reader, { name: 'Design', color: 'lilac' });
        const first = await followNewFeed(reader, design.id);
        const second = await followNewFeed(reader, design.id);

        const { undo } = await deleteCategory(testDb.db, reader, design.id);

        expect(undo?.category).toEqual(design);
        expect([...(undo?.feedIds ?? [])].sort()).toEqual([first, second].sort());
        expect(await categoryOf(reader, first)).toBeNull();
        expect(await namesInOrder(reader)).toEqual([]);
    });

    test("another reader's category → 404 category_not_found, and it stays", async () => {
        const owner = await newUser(testDb.db);
        const { id } = await createCategory(testDb.db, owner, { name: 'Design' });

        expect(await httpErrorFrom(deleteCategory(testDb.db, await newUser(testDb.db), id))).toMatchObject({ status: 404, code: 'category_not_found' });
        expect(await namesInOrder(owner)).toEqual(['Design']);
    });

    test('more feeds than MAX_UNDO_ENTRIES: still deleted, but undo is null', async () => {
        const reader = await newUser(testDb.db);
        const { id } = await createCategory(testDb.db, reader, { name: 'Huge' });
        const urls = Array.from({ length: MAX_UNDO_ENTRIES + 1 }, (_, n) => ({ url: `https://feeds.example/${n}.xml`, title: 'Feed' }));
        const feedRows = await testDb.db.insert(feeds).values(urls).returning({ id: feeds.id });

        await testDb.db.insert(subscriptions).values(feedRows.map((feed) => ({ userId: reader, feedId: feed.id, categoryId: id })));

        expect(await deleteCategory(testDb.db, reader, id)).toEqual({ undo: null });
        expect(await namesInOrder(reader)).toEqual([]);
    });
});

describe('restoreCategory', () => {
    // Deletes the middle of A, B, C and returns the undo, with one feed in B.
    async function deleteMiddle(reader: string): Promise<{ undo: CategoryUndo; feedId: string }> {
        await createCategory(testDb.db, reader, { name: 'A' });

        const b = await createCategory(testDb.db, reader, { name: 'B', color: 'aqua' });

        await createCategory(testDb.db, reader, { name: 'C' });

        const feedId = await followNewFeed(reader, b.id);
        const { undo } = await deleteCategory(testDb.db, reader, b.id);

        if (!undo)
            throw new Error('expected an undo');

        return { undo, feedId };
    }

    test('puts it back with the same id, place and feeds', async () => {
        const reader = await newUser(testDb.db);
        const { undo, feedId } = await deleteMiddle(reader);

        expect(await restoreCategory(testDb.db, reader, undo)).toEqual({ category: undo.category, created: true });
        expect(await namesInOrder(reader)).toEqual(['A', 'B', 'C']);
        expect(await categoryOf(reader, feedId)).toBe(undo.category.id);
    });

    test('a second restore changes nothing and answers created: false', async () => {
        const reader = await newUser(testDb.db);
        const { undo } = await deleteMiddle(reader);

        await restoreCategory(testDb.db, reader, undo);

        expect(await restoreCategory(testDb.db, reader, undo)).toEqual({ category: undo.category, created: false });
        expect(await namesInOrder(reader)).toEqual(['A', 'B', 'C']);
    });

    test('leaves feeds the reader moved or unfollowed since', async () => {
        const reader = await newUser(testDb.db);
        const { undo, feedId } = await deleteMiddle(reader);
        const other = await createCategory(testDb.db, reader, { name: 'Other' });
        const unfollowed = crypto.randomUUID();

        await testDb.db.update(subscriptions).set({ categoryId: other.id }).where(eq(subscriptions.feedId, feedId));
        await restoreCategory(testDb.db, reader, { ...undo, feedIds: [feedId, unfollowed] });

        expect(await categoryOf(reader, feedId)).toBe(other.id);
    });

    test("never moves another reader's feeds", async () => {
        const reader = await newUser(testDb.db);
        const { undo } = await deleteMiddle(reader);
        const stranger = await newUser(testDb.db);
        const strangersFeed = await followNewFeed(stranger, null);

        await restoreCategory(testDb.db, reader, { ...undo, feedIds: [strangersFeed] });

        expect(await categoryOf(stranger, strangersFeed)).toBeNull();
    });

    test('an id another reader has → 409 category_exists, and that category is untouched', async () => {
        const owner = await newUser(testDb.db);
        const theirs = await createCategory(testDb.db, owner, { name: 'Theirs' });
        const reader = await newUser(testDb.db);

        expect(await httpErrorFrom(restoreCategory(testDb.db, reader, { category: { ...theirs, name: 'Mine' }, feedIds: [] }))).toMatchObject({
            status: 409,
            code: 'category_exists',
        });
        expect(await namesInOrder(owner)).toEqual(['Theirs']);
        expect(await namesInOrder(reader)).toEqual([]);
    });

    test('a name taken since → 409 category_name_taken, and nothing moves', async () => {
        const reader = await newUser(testDb.db);
        const { undo } = await deleteMiddle(reader);

        await createCategory(testDb.db, reader, { name: 'b' });

        expect(await httpErrorFrom(restoreCategory(testDb.db, reader, undo))).toMatchObject({ status: 409, code: 'category_name_taken' });
        expect(await namesInOrder(reader)).toEqual(['A', 'C', 'b']);
    });

    test('at MAX_CATEGORIES → 409 category_limit_reached, and the insert is rolled back', async () => {
        const reader = await newUser(testDb.db);
        const { undo } = await deleteMiddle(reader);

        await fillCategories(reader, MAX_CATEGORIES - 2);

        expect(await httpErrorFrom(restoreCategory(testDb.db, reader, undo))).toMatchObject({ status: 409, code: 'category_limit_reached' });
        expect(await testDb.db.$count(categories, eq(categories.userId, reader))).toBe(MAX_CATEGORIES);
    });
});
