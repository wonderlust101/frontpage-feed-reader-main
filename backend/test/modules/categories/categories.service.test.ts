// The categories service against an in-memory Postgres (PGlite): a reader may only use and change their own categories.

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { MAX_CATEGORIES, MAX_PINS, MAX_UNDO_ENTRIES, type CategoryUndo } from '@frontpage/shared';
import { categories, feeds, subscriptions } from '../../../src/db/schema';
import { HttpError } from '../../../src/errors';
import {
    assertOwnCategory,
    createCategory,
    deleteCategories,
    getCategory,
    lockOwnCategory,
    reorderCategories,
    restoreCategories,
    updateCategory,
} from '../../../src/modules/categories/categories.service';
import { pinTargets } from '../../../src/modules/pins/pins.service';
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

describe('lockOwnCategory', () => {
    test("passes for the reader's own category inside a transaction", async () => {
        const reader = await newUser(testDb.db);
        const categoryId = await newCategory(testDb.db, reader);

        expect(await testDb.db.transaction((tx) => lockOwnCategory(tx, reader, categoryId))).toBeUndefined();
    });

    test("another reader's category → 404 category_not_found", async () => {
        const categoryId = await newCategory(testDb.db, await newUser(testDb.db));
        const reader = await newUser(testDb.db);

        expect(await httpErrorFrom(testDb.db.transaction((tx) => lockOwnCategory(tx, reader, categoryId)))).toMatchObject({
            status: 404,
            code: 'category_not_found',
        });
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

        expect(await updateCategory(testDb.db, reader, id, { name: 'UI' })).toEqual({ id, name: 'UI', color: 'rose', position: 0, pinPosition: null });
        expect(await updateCategory(testDb.db, reader, id, { color: null })).toEqual({ id, name: 'UI', color: null, position: 0, pinPosition: null });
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
            .values(feedRows.map((feed, n) => ({ userId: reader, feedId: feed.id, categoryId: n % 2 === 0 ? big.id : small.id })));

        expect(await deleteCategories(testDb.db, reader, [big.id, small.id])).toEqual({ undo: null });
        expect(await namesInOrder(reader)).toEqual([]);
    });
});

describe('restoreCategories', () => {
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

        expect((await getCategory(testDb.db, reader, design.id)).pinPosition).toBe(0);
        expect((await getCategory(testDb.db, reader, news.id)).pinPosition).toBe(1);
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

        expect((await getCategory(testDb.db, reader, design.id)).pinPosition).toBeNull();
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
