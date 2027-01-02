// Moving, removing and restoring several subscriptions at once, against an in-memory Postgres (PGlite): all or nothing,
// only the reader's own rows, and an undo that puts back exactly what was removed (read state included).

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { and, eq, sql } from 'drizzle-orm';
import { MAX_PINS, MAX_SUBSCRIPTIONS, MAX_UNDO_ENTRIES, type SubscriptionUndo } from '@frontpage/shared';
import { bookmarks, categories, feeds, itemReadStates, items, subscriptions } from '../../../src/db/schema';
import { microsecondUtcText } from '../../../src/db/time';
import { countItems } from '../../../src/modules/items/items.queries';
import { pinTargets, reorderPins } from '../../../src/modules/pins/pins.service';
import { moveSubscriptions, removeSubscriptions, restoreSubscriptions, setLayouts } from '../../../src/modules/subscriptions/subscriptions.batch';
import { createTestDb } from '../../helpers/test-db';
import { httpErrorFrom } from '../../helpers/errors';
import { SAMPLE_UUID, followManyFeeds, newCategory, newFeed, newUser, uniqueSlug } from '../../helpers/factories';

// A cutoff with microseconds, and items first seen a microsecond either side of it: a cutoff rounded to milliseconds
// would flip the first one to unread.
const CUTOFF = '2026-03-01T10:05:00.123456Z';
const JUST_BEFORE_CUTOFF = '2026-03-01T10:05:00.123455Z';
const JUST_AFTER_CUTOFF = '2026-03-01T10:05:00.123457Z';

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

// Subscribes `userId` to `feedId` and returns the subscription id.
async function follow(userId: string, feedId: string, values: { categoryId?: string; customTitle?: string; slug?: string; readCutoff?: string; layout?: 'list' | 'media' | 'cards' } = {}): Promise<string> {
    const [row] = await testDb.db
        .insert(subscriptions)
        .values({
            userId,
            feedId,
            categoryId: values.categoryId ?? null,
            customTitle: values.customTitle ?? null,
            slug: values.slug ?? uniqueSlug(),
            layout: values.layout ?? null,
            readCutoff: values.readCutoff ? sql`${values.readCutoff}::timestamptz` : null,
        })
        .returning({ id: subscriptions.id });

    if (!row)
        throw new Error('Inserting the subscription returned no row');

    return row.id;
}

// A new feed that `userId` follows; returns both ids.
async function followNewFeed(userId: string, values: Parameters<typeof follow>[2] = {}): Promise<{ feedId: string; subscriptionId: string }> {
    const feedId = await newFeed(testDb.db);

    return { feedId, subscriptionId: await follow(userId, feedId, values) };
}

// Inserts an item in `feedId` first seen at `firstSeenAt` (microsecond ISO text) and returns its id.
async function newItem(feedId: string, firstSeenAt = JUST_AFTER_CUTOFF): Promise<string> {
    const id = crypto.randomUUID();

    await testDb.db.insert(items).values({
        id,
        feedId,
        guid: id,
        title: 'Item',
        summary: 'A short excerpt.',
        contentHtml: '<p>The whole article.</p>',
        hasFullContent: true,
        firstSeenAt: sql`${firstSeenAt}::timestamptz`,
        contentHash: 'hash',
    });

    return id;
}

async function mark(userId: string, itemId: string, isRead: boolean) {
    await testDb.db.insert(itemReadStates).values({ userId, itemId, isRead });
}

// The reader's subscriptions as an undo holds them, in feed order.
function subscriptionsOf(userId: string) {
    return testDb.db
        .select({
            id: subscriptions.id,
            feedId: subscriptions.feedId,
            customTitle: subscriptions.customTitle,
            slug: subscriptions.slug,
            categoryId: subscriptions.categoryId,
            readCutoff: sql<string | null>`${microsecondUtcText(subscriptions.readCutoff)}`,
            createdAt: microsecondUtcText(subscriptions.createdAt),
            pinPosition: subscriptions.pinPosition,
            layout: subscriptions.layout,
        })
        .from(subscriptions)
        .where(eq(subscriptions.userId, userId))
        .orderBy(subscriptions.feedId);
}

// The reader's stored marks, sorted by item id.
function marksOf(userId: string) {
    return testDb.db
        .select({ itemId: itemReadStates.itemId, isRead: itemReadStates.isRead })
        .from(itemReadStates)
        .where(eq(itemReadStates.userId, userId))
        .orderBy(itemReadStates.itemId);
}

// Removes `ids` and returns the undo, failing the test if there is none.
async function removeWithUndo(userId: string, ids: string[]): Promise<SubscriptionUndo> {
    const { undo } = await removeSubscriptions(testDb.db, userId, ids);

    if (!undo)
        throw new Error('expected an undo');

    return undo;
}

describe('setLayouts', () => {
    test('sets every listed feed’s layout, or clears it, and answers with their ids', async () => {
        const reader = await newUser(testDb.db);
        const [first, second, other] = [await followNewFeed(reader), await followNewFeed(reader, { layout: 'media' }), await followNewFeed(reader, { layout: 'media' })];
        const ids = [first.subscriptionId, second.subscriptionId];
        const layouts = async () => new Map((await subscriptionsOf(reader)).map((row) => [row.id, row.layout]));

        expect((await setLayouts(testDb.db, reader, { ids, layout: 'cards' })).updated.sort()).toEqual([...ids].sort());
        expect(await layouts()).toEqual(new Map([[first.subscriptionId, 'cards'], [second.subscriptionId, 'cards'], [other.subscriptionId, 'media']]));

        await setLayouts(testDb.db, reader, { ids, layout: null });
        expect(await layouts()).toEqual(new Map([[first.subscriptionId, null], [second.subscriptionId, null], [other.subscriptionId, 'media']]));
    });

    test('one unfollowed meanwhile, or another reader’s, is skipped and not in the answer', async () => {
        const [reader, stranger] = [await newUser(testDb.db), await newUser(testDb.db)];
        const [own, theirs] = [await followNewFeed(reader), await followNewFeed(stranger)];

        expect(await setLayouts(testDb.db, reader, { ids: [own.subscriptionId, theirs.subscriptionId, SAMPLE_UUID], layout: 'cards' })).toEqual({ updated: [own.subscriptionId] });
        expect((await subscriptionsOf(stranger))[0]?.layout).toBeNull();
    });
});

describe('moveSubscriptions', () => {
    test('moves every listed subscription into the category and leaves the others alone', async () => {
        const reader = await newUser(testDb.db);
        const design = await newCategory(testDb.db, reader, 'Design');
        const first = await followNewFeed(reader);
        const second = await followNewFeed(reader);
        const untouched = await followNewFeed(reader);

        await moveSubscriptions(testDb.db, reader, { ids: [first.subscriptionId, second.subscriptionId], categoryId: design });

        const categoryById = new Map((await subscriptionsOf(reader)).map((row) => [row.id, row.categoryId]));

        expect(categoryById.get(first.subscriptionId)).toBe(design);
        expect(categoryById.get(second.subscriptionId)).toBe(design);
        expect(categoryById.get(untouched.subscriptionId)).toBeNull();
    });

    test('moving keeps the feed layout', async () => {
        const reader = await newUser(testDb.db);
        const design = await newCategory(testDb.db, reader, 'Design');
        const { subscriptionId } = await followNewFeed(reader, { layout: 'media' });

        await moveSubscriptions(testDb.db, reader, { ids: [subscriptionId], categoryId: design });

        expect((await subscriptionsOf(reader))[0]).toMatchObject({ categoryId: design, layout: 'media' });
    });

    test('null moves them to Uncategorized, and one already in the target is fine', async () => {
        const reader = await newUser(testDb.db);
        const design = await newCategory(testDb.db, reader, 'Design');
        const inDesign = await followNewFeed(reader, { categoryId: design });
        const alreadyUncategorized = await followNewFeed(reader);

        await moveSubscriptions(testDb.db, reader, { ids: [inDesign.subscriptionId, alreadyUncategorized.subscriptionId], categoryId: null });

        expect((await subscriptionsOf(reader)).map((row) => row.categoryId)).toEqual([null, null]);
    });

    test("one subscription that isn't the reader's → 404 subscription_not_found, and none of them moves", async () => {
        const reader = await newUser(testDb.db);
        const design = await newCategory(testDb.db, reader, 'Design');
        const mine = await followNewFeed(reader);
        const theirs = await followNewFeed(await newUser(testDb.db));

        const moving = moveSubscriptions(testDb.db, reader, { ids: [mine.subscriptionId, theirs.subscriptionId], categoryId: design });

        expect(await httpErrorFrom(moving)).toMatchObject({ status: 404, code: 'subscription_not_found' });
        expect((await subscriptionsOf(reader)).map((row) => row.categoryId)).toEqual([null]);
    });

    test("a category that isn't the reader's → 404 category_not_found, and none of them moves", async () => {
        const reader = await newUser(testDb.db);
        const othersCategory = await newCategory(testDb.db, await newUser(testDb.db), 'Private');
        const mine = await followNewFeed(reader);

        expect(await httpErrorFrom(moveSubscriptions(testDb.db, reader, { ids: [mine.subscriptionId], categoryId: othersCategory }))).toMatchObject({
            status: 404,
            code: 'category_not_found',
        });
        expect((await subscriptionsOf(reader)).map((row) => row.categoryId)).toEqual([null]);
    });
});

describe('removeSubscriptions', () => {
    test("removes them and the reader's read marks on those feeds; keeps bookmarks, the feeds, their items and everyone else's data", async () => {
        const reader = await newUser(testDb.db);
        const other = await newUser(testDb.db);
        const leaving = await followNewFeed(reader);
        const staying = await followNewFeed(reader);

        await follow(other, leaving.feedId);

        const leaveOne = await newItem(leaving.feedId);
        const leaveTwo = await newItem(leaving.feedId);
        const stayOne = await newItem(staying.feedId);

        await mark(reader, leaveOne, true);
        await mark(reader, leaveTwo, false);
        await mark(reader, stayOne, true);
        await mark(other, leaveOne, true);
        await testDb.db.insert(bookmarks).values({ userId: reader, itemId: leaveOne });

        await removeSubscriptions(testDb.db, reader, [leaving.subscriptionId]);

        expect((await subscriptionsOf(reader)).map((row) => row.id)).toEqual([staying.subscriptionId]);
        expect(await subscriptionsOf(other)).toHaveLength(1);
        expect(await marksOf(reader)).toEqual([{ itemId: stayOne, isRead: true }]);
        expect(await marksOf(other)).toEqual([{ itemId: leaveOne, isRead: true }]);
        expect(await testDb.db.select().from(bookmarks).where(eq(bookmarks.userId, reader))).toHaveLength(1);
        expect(await testDb.db.select().from(feeds).where(eq(feeds.id, leaving.feedId))).toHaveLength(1);
        expect(await testDb.db.select().from(items).where(eq(items.feedId, leaving.feedId))).toHaveLength(2);
    });

    test('removes several at once; the undo holds each as it was (microseconds kept) and their marks', async () => {
        const reader = await newUser(testDb.db);
        const design = await newCategory(testDb.db, reader, 'Design');
        const first = await followNewFeed(reader, { categoryId: design, customTitle: 'Mine', readCutoff: CUTOFF });
        const second = await followNewFeed(reader);
        const marked = await newItem(first.feedId);

        await mark(reader, marked, true);

        const before = await subscriptionsOf(reader);
        const undo = await removeWithUndo(reader, [first.subscriptionId, second.subscriptionId]);

        expect(undo.subscriptions).toEqual(before);
        expect(undo.subscriptions.find((row) => row.id === first.subscriptionId)?.readCutoff).toBe(CUTOFF);
        expect(undo.marks).toEqual([{ itemId: marked, isRead: true }]);
        expect(await subscriptionsOf(reader)).toEqual([]);
    });

    test('the undo restores the feed layout', async () => {
        const reader = await newUser(testDb.db);
        const { subscriptionId } = await followNewFeed(reader, { layout: 'cards' });
        const undo = await removeWithUndo(reader, [subscriptionId]);

        await restoreSubscriptions(testDb.db, reader, undo);

        expect((await subscriptionsOf(reader))[0]?.layout).toBe('cards');
    });

    test('removing twice → 404 subscription_not_found the second time', async () => {
        const reader = await newUser(testDb.db);
        const { subscriptionId } = await followNewFeed(reader);

        await removeSubscriptions(testDb.db, reader, [subscriptionId]);

        expect(await httpErrorFrom(removeSubscriptions(testDb.db, reader, [subscriptionId]))).toMatchObject({ status: 404, code: 'subscription_not_found' });
    });

    test("one id that isn't the reader's → 404 subscription_not_found, and none of them is removed", async () => {
        const reader = await newUser(testDb.db);
        const owner = await newUser(testDb.db);
        const mine = await followNewFeed(reader);
        const theirs = await followNewFeed(owner);

        expect(await httpErrorFrom(removeSubscriptions(testDb.db, reader, [mine.subscriptionId, theirs.subscriptionId]))).toMatchObject({
            status: 404,
            code: 'subscription_not_found',
        });
        expect(await subscriptionsOf(reader)).toHaveLength(1);
        expect(await subscriptionsOf(owner)).toHaveLength(1);
    });

    test('an id that matches no subscription → 404 subscription_not_found', async () => {
        const reader = await newUser(testDb.db);
        const mine = await followNewFeed(reader);

        expect(await httpErrorFrom(removeSubscriptions(testDb.db, reader, [mine.subscriptionId, SAMPLE_UUID]))).toMatchObject({
            status: 404,
            code: 'subscription_not_found',
        });
        expect(await subscriptionsOf(reader)).toHaveLength(1);
    });

    test('more than MAX_UNDO_ENTRIES marks: all removed, and the undo brings back the feed without them', async () => {
        const reader = await newUser(testDb.db);
        const { feedId, subscriptionId } = await followNewFeed(reader);
        const itemIds = Array.from({ length: MAX_UNDO_ENTRIES + 1 }, () => crypto.randomUUID());

        await testDb.db.insert(items).values(
            itemIds.map((id) => ({ id, feedId, guid: id, title: 'Item', summary: '', contentHtml: '', hasFullContent: false, contentHash: 'hash' })),
        );
        await testDb.db.insert(itemReadStates).values(itemIds.map((itemId) => ({ userId: reader, itemId, isRead: true })));

        const before = await subscriptionsOf(reader);
        const { undo, areMarksLost } = await removeSubscriptions(testDb.db, reader, [subscriptionId]);

        expect({ undo, areMarksLost }).toEqual({ undo: { subscriptions: before, marks: [] }, areMarksLost: true });
        expect(await subscriptionsOf(reader)).toEqual([]);
        expect(await marksOf(reader)).toEqual([]);

        await restoreSubscriptions(testDb.db, reader, undo!);
        expect(await subscriptionsOf(reader)).toEqual(before);
    });

    test('more than MAX_UNDO_ENTRIES feeds: undo is null', async () => {
        const reader = await newUser(testDb.db);

        await followManyFeeds(testDb.db, reader, MAX_UNDO_ENTRIES + 1);

        const ids = (await subscriptionsOf(reader)).map((row) => row.id);

        expect(await removeSubscriptions(testDb.db, reader, ids)).toMatchObject({ undo: null });
        expect(await subscriptionsOf(reader)).toEqual([]);
    });
});

describe('removeSubscriptions with emptyCategoryIds', () => {
    // The reader's category ids, sorted.
    async function categoryIdsOf(userId: string): Promise<string[]> {
        const rows = await testDb.db.select({ id: categories.id }).from(categories).where(eq(categories.userId, userId)).orderBy(categories.id);

        return rows.map((row) => row.id);
    }

    test('deletes a named category the removal leaves empty, and the undo is the same as without it', async () => {
        const reader = await newUser(testDb.db);
        const [science, untouched] = [await newCategory(testDb.db, reader, 'Science'), await newCategory(testDb.db, reader, 'Empty', 1)];
        const { feedId, subscriptionId } = await followNewFeed(reader, { categoryId: science });

        await mark(reader, await newItem(feedId), false);

        const expected = { undo: { subscriptions: await subscriptionsOf(reader), marks: await marksOf(reader) }, areMarksLost: false };

        expect(await removeSubscriptions(testDb.db, reader, [subscriptionId], [science])).toEqual(expected);
        expect(await categoryIdsOf(reader)).toEqual([untouched]);
    });

    test('keeps one that still holds a feed', async () => {
        const reader = await newUser(testDb.db);
        const [science, travel] = [await newCategory(testDb.db, reader, 'Science'), await newCategory(testDb.db, reader, 'Travel', 1)];
        const leaving = await followNewFeed(reader, { categoryId: science });
        const staying = await followNewFeed(reader, { categoryId: science });

        await removeSubscriptions(testDb.db, reader, [leaving.subscriptionId], [science, travel]);

        expect(await categoryIdsOf(reader)).toEqual([science]);
        expect(await subscriptionsOf(reader)).toMatchObject([{ id: staying.subscriptionId, categoryId: science }]);
    });

    test("another reader's id does nothing, even when theirs is empty", async () => {
        const [reader, other] = [await newUser(testDb.db), await newUser(testDb.db)];
        const theirs = await newCategory(testDb.db, other, 'Science');
        const { subscriptionId } = await followNewFeed(reader);

        await removeSubscriptions(testDb.db, reader, [subscriptionId], [theirs, SAMPLE_UUID]);

        expect(await subscriptionsOf(reader)).toEqual([]);
        expect(await categoryIdsOf(other)).toEqual([theirs]);
    });

    test('a removal that is refused keeps the category', async () => {
        const reader = await newUser(testDb.db);
        const empty = await newCategory(testDb.db, reader, 'Science');

        expect(await httpErrorFrom(removeSubscriptions(testDb.db, reader, [SAMPLE_UUID], [empty]))).toMatchObject({ code: 'subscription_not_found' });
        expect(await categoryIdsOf(reader)).toEqual([empty]);
    });

    test('without it, a category left empty stays and no category is read or locked', async () => {
        const reader = await newUser(testDb.db);
        const science = await newCategory(testDb.db, reader, 'Science');
        const { subscriptionId } = await followNewFeed(reader, { categoryId: science });

        testDb.queries.length = 0;
        await removeSubscriptions(testDb.db, reader, [subscriptionId]);

        expect(testDb.queries.filter((query) => query.includes('"categories"'))).toEqual([]);
        expect(await categoryIdsOf(reader)).toEqual([science]);
    });

    test('locks the categories in id order before the subscriptions, so it can\'t deadlock with a follow', async () => {
        const reader = await newUser(testDb.db);
        const science = await newCategory(testDb.db, reader, 'Science');
        const { subscriptionId } = await followNewFeed(reader, { categoryId: science });

        testDb.queries.length = 0;
        await removeSubscriptions(testDb.db, reader, [subscriptionId], [science]);

        // PGlite has one connection, so the deadlock itself can't happen here; the order of the locks is what prevents it.
        const locks = testDb.queries.filter((query) => query.includes('for update'));

        expect(locks.map((query) => /from "(\w+)"/.exec(query)?.[1])).toEqual(['categories', 'subscriptions']);
        expect(locks[0]).toContain('order by "categories"."id" for update');
    });
});

describe('restoreSubscriptions', () => {
    test('takes the old slug back when free, else the next free one', async () => {
        const reader = await newUser(testDb.db);
        const first = await followNewFeed(reader, { customTitle: 'Tech', slug: 'tech' });
        const second = await followNewFeed(reader, { customTitle: 'News', slug: 'news' });
        const undo = await removeWithUndo(reader, [first.subscriptionId, second.subscriptionId]);

        await followNewFeed(reader, { customTitle: 'Tech!', slug: 'tech' });
        await restoreSubscriptions(testDb.db, reader, undo);

        const slugs = await testDb.db.select({ id: subscriptions.id, slug: subscriptions.slug }).from(subscriptions).where(eq(subscriptions.userId, reader));
        const slugOf = (id: string) => slugs.find((row) => row.id === id)?.slug;

        expect(slugOf(first.subscriptionId)).toBe('tech-2');
        expect(slugOf(second.subscriptionId)).toBe('news');
    });

    test('a forged undo with a UUID-shaped slug gets the slug its title gives', async () => {
        const reader = await newUser(testDb.db);
        const followed = await followNewFeed(reader, { customTitle: 'Tech', slug: 'tech' });
        const undo = await removeWithUndo(reader, [followed.subscriptionId]);
        const forged = { ...undo, subscriptions: undo.subscriptions.map((entry) => ({ ...entry, slug: '5d0e2b1c-7f3a-4e8d-9c6b-2a1f0e9d8c7b' })) };

        await restoreSubscriptions(testDb.db, reader, forged);

        const [row] = await testDb.db.select({ slug: subscriptions.slug }).from(subscriptions).where(eq(subscriptions.userId, reader));

        expect(row?.slug).toBe('tech');
    });

    test('locks categories, then feeds, each in id order, so it can\'t deadlock with a category delete or a feed merge', async () => {
        const reader = await newUser(testDb.db);
        const design = await newCategory(testDb.db, reader, 'Design');
        const news = await newCategory(testDb.db, reader, 'News', 1);
        const first = await followNewFeed(reader, { categoryId: design });
        const second = await followNewFeed(reader, { categoryId: news });
        const undo = await removeWithUndo(reader, [first.subscriptionId, second.subscriptionId]);

        testDb.queries.length = 0;
        await restoreSubscriptions(testDb.db, reader, undo);

        // PGlite has one connection, so the deadlock itself can't happen here; the order of the locks is what prevents it.
        const locks = testDb.queries.filter((query) => query.includes('for key share'));

        expect(locks.map((query) => /from "(\w+)"/.exec(query)?.[1])).toEqual(['categories', 'feeds']);
        expect(locks[0]).toContain('order by "categories"."id" for key share');
        expect(locks[1]).toContain('order by "feeds"."id" for key share');
    });

    test('puts them back exactly: same ids, titles, categories, cutoffs, dates, marks, and so the same counts', async () => {
        const reader = await newUser(testDb.db);
        const design = await newCategory(testDb.db, reader, 'Design');
        const first = await followNewFeed(reader, { categoryId: design, customTitle: 'Mine', readCutoff: CUTOFF });
        const second = await followNewFeed(reader);

        await newItem(first.feedId, JUST_BEFORE_CUTOFF);

        const openedAfterCutoff = await newItem(first.feedId, JUST_AFTER_CUTOFF);
        const keptUnread = await newItem(second.feedId);

        await mark(reader, openedAfterCutoff, true);
        await mark(reader, keptUnread, true);

        const subscriptionsBefore = await subscriptionsOf(reader);
        const marksBefore = await marksOf(reader);
        const countsBefore = await countItems(testDb.db, reader);
        const undo = await removeWithUndo(reader, [first.subscriptionId, second.subscriptionId]);

        const result = await restoreSubscriptions(testDb.db, reader, undo);

        expect(result.failed).toEqual([]);
        expect(result.subscriptions.map((subscription) => subscription.id).sort()).toEqual([first.subscriptionId, second.subscriptionId].sort());
        expect(await subscriptionsOf(reader)).toEqual(subscriptionsBefore);
        expect(await marksOf(reader)).toEqual(marksBefore);
        expect(await countItems(testDb.db, reader)).toEqual(countsBefore);
    });

    test('a pinned feed comes back pinned, in its place among the pins', async () => {
        const reader = await newUser(testDb.db);
        const first = await followNewFeed(reader);
        const second = await followNewFeed(reader);

        await pinTargets(testDb.db, reader, [{ type: 'feed', id: first.subscriptionId }, { type: 'feed', id: second.subscriptionId }]);

        const undo = await removeWithUndo(reader, [first.subscriptionId]);

        expect(undo.subscriptions[0]?.pinPosition).toBe(0);

        await restoreSubscriptions(testDb.db, reader, undo);

        const pins = (await subscriptionsOf(reader)).map(({ id, pinPosition }) => ({ id, pinPosition }));

        expect(pins).toEqual(
            expect.arrayContaining([
                { id: first.subscriptionId, pinPosition: 0 },
                { id: second.subscriptionId, pinPosition: 1 },
            ]),
        );
    });

    test('a pinned feed whose place was taken since comes back after the last pin, so no two pins share one', async () => {
        const reader = await newUser(testDb.db);
        const followed = [await followNewFeed(reader), await followNewFeed(reader), await followNewFeed(reader)];
        const [a, b, c] = followed.map((feed) => feed.subscriptionId);

        await pinTargets(testDb.db, reader, [a!, b!, c!].map((id) => ({ type: 'feed' as const, id })));

        const undo = await removeWithUndo(reader, [b!]);

        // C moves into B's old place (1) before the undo.
        await reorderPins(testDb.db, reader, [a!, c!].map((id) => ({ type: 'feed' as const, id })));
        await restoreSubscriptions(testDb.db, reader, undo);

        const pinPositionOf = new Map((await subscriptionsOf(reader)).map(({ id, pinPosition }) => [id, pinPosition]));

        expect([a, b, c].map((id) => pinPositionOf.get(id!))).toEqual([0, 2, 1]);
    });

    test(`a pinned feed comes back unpinned when ${MAX_PINS} pins were added since`, async () => {
        const reader = await newUser(testDb.db);
        const { subscriptionId } = await followNewFeed(reader);

        await pinTargets(testDb.db, reader, [{ type: 'feed', id: subscriptionId }]);

        const undo = await removeWithUndo(reader, [subscriptionId]);
        const others = await Promise.all(Array.from({ length: MAX_PINS }, () => followNewFeed(reader)));

        await pinTargets(
            testDb.db,
            reader,
            others.map((other) => ({ type: 'feed', id: other.subscriptionId })),
        );
        await restoreSubscriptions(testDb.db, reader, undo);

        expect((await subscriptionsOf(reader)).find((row) => row.id === subscriptionId)?.pinPosition).toBeNull();
    });

    test('a restore that would pass MAX_SUBSCRIPTIONS → 409 subscription_limit_reached, and nothing comes back', async () => {
        const reader = await newUser(testDb.db);
        const { feedId, subscriptionId } = await followNewFeed(reader);
        const item = await newItem(feedId);

        await mark(reader, item, true);

        const undo = await removeWithUndo(reader, [subscriptionId]);

        await followManyFeeds(testDb.db, reader, MAX_SUBSCRIPTIONS);

        expect(await httpErrorFrom(restoreSubscriptions(testDb.db, reader, undo))).toMatchObject({ status: 409, code: 'subscription_limit_reached' });
        expect(await subscriptionsOf(reader)).toHaveLength(MAX_SUBSCRIPTIONS);
        expect((await subscriptionsOf(reader)).some((row) => row.id === subscriptionId)).toBe(false);
        expect(await marksOf(reader)).toEqual([]);
    });

    test('a category deleted since → the feed comes back in Uncategorized', async () => {
        const reader = await newUser(testDb.db);
        const design = await newCategory(testDb.db, reader, 'Design');
        const { subscriptionId } = await followNewFeed(reader, { categoryId: design });
        const undo = await removeWithUndo(reader, [subscriptionId]);

        await testDb.db.delete(categories).where(eq(categories.id, design));
        await restoreSubscriptions(testDb.db, reader, undo);

        expect((await subscriptionsOf(reader)).map((row) => row.categoryId)).toEqual([null]);
    });

    test("another reader's category in the undo → the feed comes back in Uncategorized, never in theirs", async () => {
        const reader = await newUser(testDb.db);
        const othersCategory = await newCategory(testDb.db, await newUser(testDb.db), 'Private');
        const { subscriptionId } = await followNewFeed(reader);
        const undo = await removeWithUndo(reader, [subscriptionId]);

        await restoreSubscriptions(testDb.db, reader, { ...undo, subscriptions: undo.subscriptions.map((row) => ({ ...row, categoryId: othersCategory })) });

        expect((await subscriptionsOf(reader)).map((row) => row.categoryId)).toEqual([null]);
    });

    test('a feed the reader follows again since → listed as already_subscribed; that subscription and its marks are untouched', async () => {
        const reader = await newUser(testDb.db);
        const { feedId, subscriptionId } = await followNewFeed(reader);
        const item = await newItem(feedId);

        await mark(reader, item, true);

        const undo = await removeWithUndo(reader, [subscriptionId]);
        const again = await follow(reader, feedId);

        await mark(reader, item, false);

        expect(await restoreSubscriptions(testDb.db, reader, undo)).toEqual({ subscriptions: [], failed: [{ id: subscriptionId, code: 'already_subscribed' }] });
        expect((await subscriptionsOf(reader)).map((row) => row.id)).toEqual([again]);
        expect(await marksOf(reader)).toEqual([{ itemId: item, isRead: false }]);
    });

    test('a feed that is gone since → listed as feed_not_found; the others come back', async () => {
        const reader = await newUser(testDb.db);
        const gone = await followNewFeed(reader);
        const kept = await followNewFeed(reader);
        const undo = await removeWithUndo(reader, [gone.subscriptionId, kept.subscriptionId]);

        await testDb.db.delete(feeds).where(eq(feeds.id, gone.feedId));

        const result = await restoreSubscriptions(testDb.db, reader, undo);

        expect(result.failed).toEqual([{ id: gone.subscriptionId, code: 'feed_not_found' }]);
        expect(result.subscriptions.map((subscription) => subscription.id)).toEqual([kept.subscriptionId]);
    });

    test("another reader's subscription id in the undo → listed as subscription_exists, and their row is unchanged", async () => {
        const owner = await newUser(testDb.db);
        const theirs = await followNewFeed(owner, { customTitle: 'Theirs' });
        const reader = await newUser(testDb.db);
        const ownerRowsBefore = await subscriptionsOf(owner);
        const unfollowedFeed = await newFeed(testDb.db);
        const forged: SubscriptionUndo = {
            subscriptions: [{ id: theirs.subscriptionId, feedId: unfollowedFeed, customTitle: 'Mine now', slug: 'mine-now', categoryId: null, readCutoff: null, createdAt: CUTOFF, pinPosition: null, layout: null }],
            marks: [],
        };

        expect(await restoreSubscriptions(testDb.db, reader, forged)).toEqual({ subscriptions: [], failed: [{ id: theirs.subscriptionId, code: 'subscription_exists' }] });
        expect(await subscriptionsOf(owner)).toEqual(ownerRowsBefore);
        expect(await subscriptionsOf(reader)).toEqual([]);
    });

    test('a second restore changes nothing and reports them as back', async () => {
        const reader = await newUser(testDb.db);
        const { feedId, subscriptionId } = await followNewFeed(reader);
        const item = await newItem(feedId);

        await mark(reader, item, true);

        const undo = await removeWithUndo(reader, [subscriptionId]);

        await restoreSubscriptions(testDb.db, reader, undo);

        const rowsAfterFirst = await subscriptionsOf(reader);
        const second = await restoreSubscriptions(testDb.db, reader, undo);

        expect(second.failed).toEqual([]);
        expect(second.subscriptions.map((subscription) => subscription.id)).toEqual([subscriptionId]);
        expect(await subscriptionsOf(reader)).toEqual(rowsAfterFirst);
        expect(await marksOf(reader)).toEqual([{ itemId: item, isRead: true }]);
    });

    test('marks on items outside the restored feeds are dropped', async () => {
        const reader = await newUser(testDb.db);
        const removed = await followNewFeed(reader);
        const elsewhere = await followNewFeed(reader);
        const strangersFeed = await newFeed(testDb.db);
        const itemElsewhere = await newItem(elsewhere.feedId);
        const strangersItem = await newItem(strangersFeed);
        const undo = await removeWithUndo(reader, [removed.subscriptionId]);

        await restoreSubscriptions(testDb.db, reader, {
            ...undo,
            marks: [
                { itemId: itemElsewhere, isRead: true },
                { itemId: strangersItem, isRead: true },
            ],
        });

        expect(await marksOf(reader)).toEqual([]);
        expect(
            await testDb.db
                .select()
                .from(subscriptions)
                .where(and(eq(subscriptions.userId, reader), eq(subscriptions.feedId, strangersFeed))),
        ).toEqual([]);
    });
});
