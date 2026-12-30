// The items service against in-memory Postgres (PGlite), including that a reader only ever sees their own data.

import http from 'node:http';
import https from 'node:https';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { and, eq, sql } from 'drizzle-orm';
import type { ItemSummary } from '@frontpage/shared';
import { feeds, imageSizes, itemReadStates, items, subscriptions } from '../../../src/db/schema';
import { hashSource } from '../../../src/modules/images/images.sizes';
import { iconLink, proxiedLink } from '../../../src/modules/images/images.links';
import { decodeCursor } from '../../../src/modules/items/items.cursor';
import { IS_READ, countItems } from '../../../src/modules/items/items.queries';
import { getItem, listItems } from '../../../src/modules/items/items.service';
import type { ItemListQuery, ItemScope } from '../../../src/modules/items/items.types';
import { createTestDb } from '../../helpers/test-db';
import { httpErrorFrom } from '../../helpers/errors';
import { SAMPLE_UUID, newCategory, newFeed, newUser, uniqueSlug } from '../../helpers/factories';

const NOW = new Date('2026-03-10T12:00:00.000Z');
const BASE_MS = Date.parse('2026-03-01T10:00:00.000Z');
const MINUTE_MS = 60 * 1000;
const EVERYTHING: ItemScope = { kind: 'all' };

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

// The time `n` minutes after 2026-03-01 10:00 UTC as microsecond ISO text, e.g. minutes(5) → "2026-03-01T10:05:00.000000Z".
function minutes(n: number): string {
    return new Date(BASE_MS + n * MINUTE_MS).toISOString().replace('Z', '000Z');
}

// A fixed item id ending in `n`, so a test knows which of two items with the same time sorts first (the bigger id).
function itemId(n: number): string {
    return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
}

// Inserts a healthy feed called `title` (a new item at NOW) and returns its id.
async function newHealthyFeed(title: string, overrides: { iconHash?: string; lastErrorCode?: 'timeout'; language?: string | null } = {}): Promise<string> {
    return newFeed(testDb.db, { title, lastSuccessAt: NOW, latestItemAt: NOW, ...overrides });
}

// Subscribes `userId` to `feedId`. `readCutoff` is microsecond ISO text, cast in SQL so no digits are lost.
async function follow(userId: string, feedId: string, overrides: { categoryId?: string; customTitle?: string; readCutoff?: string } = {}) {
    await testDb.db.insert(subscriptions).values({
        userId,
        feedId,
        slug: uniqueSlug(),
        categoryId: overrides.categoryId ?? null,
        customTitle: overrides.customTitle ?? null,
        readCutoff: overrides.readCutoff ? sql`${overrides.readCutoff}::timestamptz` : null,
    });
}

// Inserts an item in `feedId` first seen at `firstSeenAt` (microsecond ISO text), undated unless `publishedAt` is given; returns its id.
async function newItem(
    feedId: string,
    firstSeenAt: string,
    overrides: {
        id?: string;
        publishedAt?: string;
        title?: string;
        imageUrl?: string;
        contentHtml?: string;
        summary?: string;
        hasFullContent?: boolean;
        isLinkOnly?: boolean;
        discussionUrl?: string;
        imageAlts?: Record<string, string>;
    } = {},
): Promise<string> {
    const id = overrides.id ?? crypto.randomUUID();

    await testDb.db.insert(items).values({
        id,
        feedId,
        guid: id,
        url: `https://site.example/${id}`,
        title: overrides.title ?? `Item ${id.slice(-4)}`,
        author: 'Jane Doe',
        summary: overrides.summary ?? 'A short excerpt.',
        imageUrl: overrides.imageUrl ?? null,
        contentHtml: overrides.contentHtml ?? '<p>The whole article.</p>',
        hasFullContent: overrides.hasFullContent ?? true,
        isLinkOnly: overrides.isLinkOnly ?? false,
        discussionUrl: overrides.discussionUrl ?? null,
        imageAlts: overrides.imageAlts ?? null,
        firstSeenAt: sql`${firstSeenAt}::timestamptz`,
        publishedAt: overrides.publishedAt ? sql`${overrides.publishedAt}::timestamptz` : null,
        contentHash: 'hash',
    });

    return id;
}

// Records that `userId` marked `itemId` read (true) or unread (false).
async function mark(userId: string, itemId: string, isRead: boolean) {
    await testDb.db.insert(itemReadStates).values({ userId, itemId, isRead });
}

// A list query with the defaults (everything, all items, newest first, 30 per page, first page) and `overrides`.
function query(overrides: Partial<ItemListQuery> = {}): ItemListQuery {
    return { scope: { kind: 'all' }, unreadOnly: false, order: 'newest', limit: 30, cursor: null, ...overrides };
}

// Every item of the list, following nextCursor page by page until it is null.
async function listAll(userId: string, overrides: Partial<ItemListQuery> = {}): Promise<ItemSummary[]> {
    const all: ItemSummary[] = [];
    let cursor: ItemListQuery['cursor'] = null;

    for (let page = 0; page < 100; page++) {
        const result = await listItems(testDb.db, userId, query({ ...overrides, cursor }), NOW);

        all.push(...result.items);

        if (!result.nextCursor)
            return all;

        cursor = decodeCursor(result.nextCursor);
    }

    throw new Error('listAll: more than 100 pages');
}

// The ids of `list`, in order.
function idsOf(list: { id: string }[]): string[] {
    return list.map((item) => item.id);
}

describe('listItems: scopes', () => {
    test('"all" lists every feed the reader follows, and nothing from a feed they do not follow', async () => {
        const reader = await newUser(testDb.db);
        const [css, design, other] = [await newHealthyFeed('CSS'), await newHealthyFeed('Design'), await newHealthyFeed('Not followed')];

        await follow(reader, css);
        await follow(reader, design);

        const cssItem = await newItem(css, minutes(1));
        const designItem = await newItem(design, minutes(2));

        await newItem(other, minutes(3));

        const page = await listItems(testDb.db, reader, query(), NOW);

        expect(idsOf(page.items)).toEqual([designItem, cssItem]);
        expect(page.nextCursor).toBeNull();
    });

    test('a feed, a category and Uncategorized each list only their own items', async () => {
        const reader = await newUser(testDb.db);
        const designCategory = await newCategory(testDb.db, reader, 'Design');
        const [feedA, feedB, feedC] = [await newHealthyFeed('A'), await newHealthyFeed('B'), await newHealthyFeed('C')];

        await follow(reader, feedA, { categoryId: designCategory });
        await follow(reader, feedB, { categoryId: designCategory });
        await follow(reader, feedC);

        const [itemA, itemB, itemC] = [await newItem(feedA, minutes(1)), await newItem(feedB, minutes(2)), await newItem(feedC, minutes(3))];

        const feedPage = await listItems(testDb.db, reader, query({ scope: { kind: 'feed', feedId: feedA } }), NOW);
        const categoryPage = await listItems(testDb.db, reader, query({ scope: { kind: 'category', categoryId: designCategory } }), NOW);
        const uncategorizedPage = await listItems(testDb.db, reader, query({ scope: { kind: 'category', categoryId: null } }), NOW);

        expect(idsOf(feedPage.items)).toEqual([itemA]);
        expect(idsOf(categoryPage.items)).toEqual([itemB, itemA]);
        expect(idsOf(uncategorizedPage.items)).toEqual([itemC]);
    });

    test('an empty category, an empty Uncategorized and a feed with no items give an empty page, not a 404', async () => {
        const reader = await newUser(testDb.db);
        const emptyCategory = await newCategory(testDb.db, reader, 'Empty');
        const quietFeed = await newHealthyFeed('Quiet');

        await follow(reader, quietFeed, { categoryId: emptyCategory });

        for (const scope of [
            { kind: 'category', categoryId: emptyCategory },
            { kind: 'category', categoryId: null },
            { kind: 'feed', feedId: quietFeed },
            { kind: 'all' },
        ] as const)
            expect(await listItems(testDb.db, reader, query({ scope }), NOW)).toEqual({
                items: [],
                nextCursor: null,
                asOf: expect.any(String),
                hasPictures: scope.kind === 'feed' ? false : null,
            });
    });
});

describe('listItems: hasPictures', () => {
    // A followed feed with `total` items, item n (1 = oldest) first seen at minutes(n); it gets an image when `hasImage(n)`.
    async function feedWith(total: number, hasImage: (n: number) => boolean, imageUrl = 'https://site.example/a.jpg') {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Pictures');

        await follow(reader, feed);

        for (let n = 1; n <= total; n++)
            await newItem(feed, minutes(n), hasImage(n) ? { imageUrl } : {});

        return { reader, feed };
    }

    const hasPicturesOf = async (reader: string, feed: string, overrides: Partial<ItemListQuery> = {}) =>
        (await listItems(testDb.db, reader, query({ scope: { kind: 'feed', feedId: feed }, ...overrides }), NOW)).hasPictures;

    test('true at half of the newest 20 with an image, false below half', async () => {
        const half = await feedWith(20, (n) => n <= 10);
        const fewer = await feedWith(20, (n) => n <= 9);

        expect(await hasPicturesOf(half.reader, half.feed)).toBe(true);
        expect(await hasPicturesOf(fewer.reader, fewer.feed)).toBe(false);
    });

    test('a short feed counts what it has: 3 of 6 is true, none at all is false', async () => {
        const some = await feedWith(6, (n) => n <= 3);
        const none = await feedWith(0, () => false);

        expect(await hasPicturesOf(some.reader, some.feed)).toBe(true);
        expect(await hasPicturesOf(none.reader, none.feed)).toBe(false);
    });

    test('only the newest 20 count: 30 items where only the 10 oldest have images is false', async () => {
        const { reader, feed } = await feedWith(30, (n) => n <= 10);

        expect(await hasPicturesOf(reader, feed)).toBe(false);
    });

    test('an image address over 2048 characters counts as no picture', async () => {
        const { reader, feed } = await feedWith(4, () => true, `https://site.example/${'a'.repeat(2100 - 21)}`);

        expect(await hasPicturesOf(reader, feed)).toBe(false);
    });

    test('an image address the proxy refuses (not http or https) counts as no picture', async () => {
        const relative = await feedWith(4, () => true, '/a.jpg');
        const ftp = await feedWith(4, () => true, 'ftp://site.example/a.jpg');

        expect(await hasPicturesOf(relative.reader, relative.feed)).toBe(false);
        expect(await hasPicturesOf(ftp.reader, ftp.feed)).toBe(false);
    });

    test('the unread filter does not change the answer', async () => {
        const { reader, feed } = await feedWith(4, () => true);

        for (const item of await listAll(reader, { scope: { kind: 'feed', feedId: feed } }))
            await mark(reader, item.id, true);

        expect(await hasPicturesOf(reader, feed, { unreadOnly: true })).toBe(true);
    });

    test('is null after the first page and on the all and category scopes', async () => {
        const { reader, feed } = await feedWith(4, () => true);
        const scope = { kind: 'feed', feedId: feed } as const;
        const first = await listItems(testDb.db, reader, query({ scope, limit: 2 }), NOW);
        const second = await listItems(testDb.db, reader, query({ scope, limit: 2, cursor: decodeCursor(first.nextCursor!) }), NOW);

        expect(second.hasPictures).toBeNull();
        expect((await listItems(testDb.db, reader, query(), NOW)).hasPictures).toBeNull();
        expect((await listItems(testDb.db, reader, query({ scope: { kind: 'category', categoryId: null } }), NOW)).hasPictures).toBeNull();
    });
});

describe('listItems: authorization', () => {
    test('a feed only another reader follows, or a random id → 404 feed_not_found', async () => {
        const [ada, grace] = [await newUser(testDb.db), await newUser(testDb.db)];
        const gracesFeed = await newHealthyFeed("Grace's feed");

        await follow(grace, gracesFeed);
        await newItem(gracesFeed, minutes(1));

        for (const feedId of [gracesFeed, SAMPLE_UUID]) {
            const err = await httpErrorFrom(listItems(testDb.db, ada, query({ scope: { kind: 'feed', feedId } }), NOW));

            expect(err).toMatchObject({ status: 404, code: 'feed_not_found', message: 'Feed not found' });
        }
    });

    test("another reader's category, or a random id → 404 category_not_found", async () => {
        const [ada, grace] = [await newUser(testDb.db), await newUser(testDb.db)];
        const gracesCategory = await newCategory(testDb.db, grace, 'Design');
        const feed = await newHealthyFeed('Shared');

        await follow(grace, feed, { categoryId: gracesCategory });
        await newItem(feed, minutes(1));

        for (const categoryId of [gracesCategory, SAMPLE_UUID]) {
            const err = await httpErrorFrom(listItems(testDb.db, ada, query({ scope: { kind: 'category', categoryId } }), NOW));

            expect(err).toMatchObject({ status: 404, code: 'category_not_found' });
        }
    });

    test('on a feed both follow, each reader sees their own read state and their own title for it', async () => {
        const [ada, grace] = [await newUser(testDb.db), await newUser(testDb.db)];
        const feed = await newHealthyFeed('CSS-Tricks');

        await follow(ada, feed);
        await follow(grace, feed, { customTitle: "Grace's CSS" });

        const item = await newItem(feed, minutes(1));

        await mark(grace, item, true);

        const [adasItem] = (await listItems(testDb.db, ada, query(), NOW)).items;
        const [gracesItem] = (await listItems(testDb.db, grace, query(), NOW)).items;

        expect(adasItem).toMatchObject({ isRead: false, feed: { title: 'CSS-Tricks' } });
        expect(gracesItem).toMatchObject({ isRead: true, feed: { title: "Grace's CSS" } });
    });
});

describe('listItems: the read rule', () => {
    test('without a read cutoff or a mark, an item is unread', async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed);
        await newItem(feed, minutes(1));

        expect((await listItems(testDb.db, reader, query(), NOW)).items[0]!.isRead).toBe(false);
    });

    test('an item first seen before the cutoff is read; at or after it, unread (to the microsecond)', async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed, { readCutoff: '2026-03-01T10:00:00.000002Z' });

        const before = await newItem(feed, '2026-03-01T10:00:00.000001Z');
        const at = await newItem(feed, '2026-03-01T10:00:00.000002Z');
        const after = await newItem(feed, '2026-03-01T10:00:00.000003Z');

        const readById = Object.fromEntries((await listItems(testDb.db, reader, query(), NOW)).items.map((item) => [item.id, item.isRead]));

        expect(readById).toEqual({ [before]: true, [at]: false, [after]: false });
    });

    test('a mark beats the cutoff both ways: marked unread before it, marked read after it', async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed, { readCutoff: minutes(10) });

        const oldItem = await newItem(feed, minutes(1));
        const newItemId = await newItem(feed, minutes(20));

        await mark(reader, oldItem, false);
        await mark(reader, newItemId, true);

        const readById = Object.fromEntries((await listItems(testDb.db, reader, query(), NOW)).items.map((item) => [item.id, item.isRead]));

        expect(readById).toEqual({ [oldItem]: false, [newItemId]: true });
    });

    // The Unread list has a query of its own. Whatever the marks, cutoffs, dates and ties, it must be the full list
    // without the read ones, page by page, in the same order.
    test.each([1, 2, 3, 4, 5, 6])('the unread list is the full list without the read ones (random library %i)', async (seed) => {
        // A small repeatable random: the same library on every run.
        let state = seed * 2_654_435_761;
        const random = (below: number) => {
            state = (Math.imul(state ^ (state >>> 15), 2_246_822_519) + 0x9e3779b9) >>> 0;

            return state % below;
        };
        const reader = await newUser(testDb.db);
        const other = await newUser(testDb.db);
        const category = await newCategory(testDb.db, reader);
        const feedIds: string[] = [];

        for (let f = 0; f < 4; f++) {
            const feed = await newHealthyFeed(`Feed ${f}`);
            const readCutoff = random(4) === 0 ? undefined : minutes(random(40));

            feedIds.push(feed);
            await follow(reader, feed, { readCutoff, categoryId: random(2) ? category : undefined });
            await follow(other, feed, { readCutoff: minutes(20) });

            for (let i = 0; i < 25; i++) {
                // Few distinct times, so many articles tie; some have no date, some an old one, some one after their first sight.
                const item = await newItem(feed, minutes(random(40)), { publishedAt: random(3) ? minutes(random(12) * 5 - 10) : undefined });

                if (random(3) === 0)
                    await mark(reader, item, random(2) === 0);

                if (random(3) === 0)
                    await mark(other, item, random(2) === 0);
            }
        }

        const scopes: ItemScope[] = [EVERYTHING, { kind: 'feed', feedId: feedIds[0]! }, { kind: 'category', categoryId: category }, { kind: 'category', categoryId: null }];

        for (const scope of scopes) {
            for (const order of ['newest', 'oldest'] as const) {
                const all = await listAll(reader, { scope, order, limit: 50 });
                const unread = all.filter((item) => !item.isRead);

                for (const limit of [1, 7, 50])
                    expect(await listAll(reader, { scope, order, limit, unreadOnly: true })).toEqual(unread);
            }
        }
    }, 20_000);

    test('unreadOnly lists exactly the unread items', async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed, { readCutoff: minutes(10) });

        const markedUnread = await newItem(feed, minutes(1));

        await newItem(feed, minutes(2));

        const fresh = await newItem(feed, minutes(20));
        const markedRead = await newItem(feed, minutes(21));

        await mark(reader, markedUnread, false);
        await mark(reader, markedRead, true);

        const page = await listItems(testDb.db, reader, query({ unreadOnly: true }), NOW);

        expect(idsOf(page.items)).toEqual([fresh, markedUnread]);
        expect(page.items.every((item) => !item.isRead)).toBe(true);
    });

    test('IS_READ works in a hand-written query that joins items, the subscription and the read state (the contract for KAN-25)', async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed, { readCutoff: minutes(10) });

        const oldItem = await newItem(feed, minutes(1));
        const freshItem = await newItem(feed, minutes(20));

        const rows = await testDb.db
            .select({ id: items.id, isRead: IS_READ })
            .from(items)
            .innerJoin(subscriptions, and(eq(subscriptions.feedId, items.feedId), eq(subscriptions.userId, reader)))
            .leftJoin(itemReadStates, and(eq(itemReadStates.itemId, items.id), eq(itemReadStates.userId, reader)));

        expect(Object.fromEntries(rows.map((row) => [row.id, row.isRead]))).toEqual({ [oldItem]: true, [freshItem]: false });
    });
});

describe('listItems: since', () => {
    // Two feeds, each with one article from before minute 100 and two that arrived after it: one new, one dated long before.
    async function newArrivals() {
        const reader = await newUser(testDb.db);
        const stranger = await newUser(testDb.db);
        const [a, b, theirs] = [await newHealthyFeed('A'), await newHealthyFeed('B'), await newHealthyFeed('Theirs')];

        await follow(reader, a);
        await follow(reader, b);
        await follow(stranger, theirs);
        await newItem(theirs, minutes(101));
        await newItem(a, minutes(90));
        // Exactly then is before it: the list that says "as of then" has it.
        await newItem(b, minutes(100));

        return {
            reader,
            a,
            newest: await newItem(a, minutes(110)),
            newer: await newItem(b, minutes(105)),
            late: await newItem(a, minutes(120), { publishedAt: minutes(2) }),
            later: await newItem(b, minutes(121), { publishedAt: minutes(1) }),
        };
    }

    const since = new Date(minutes(100));

    test('lists only what arrived after it, however old its date, in the usual order', async () => {
        const { reader, a, newest, newer, late, later } = await newArrivals();

        expect(idsOf(await listAll(reader, { since }))).toEqual([newest, newer, late, later]);
        expect(idsOf(await listAll(reader, { since, order: 'oldest', limit: 1 }))).toEqual([later, late, newer, newest]);
        expect(idsOf(await listAll(reader, { since, scope: { kind: 'feed', feedId: a } }))).toEqual([newest, late]);
    });

    test('carries on from the cursor of a list without it, and a list without it carries on from its cursor', async () => {
        const { reader, newer, late, later } = await newArrivals();
        const first = await listItems(testDb.db, reader, query({ limit: 2 }), NOW);
        const next = await listItems(testDb.db, reader, query({ since, limit: 1, cursor: decodeCursor(first.nextCursor!) }), NOW);

        expect(first.items.at(-1)?.id).toBe(newer);
        expect(idsOf(next.items)).toEqual([late]);
        expect(idsOf((await listItems(testDb.db, reader, query({ cursor: decodeCursor(next.nextCursor!) }), NOW)).items)).toEqual([later]);
    });

    test('with unread, leaves out those read since, and keeps those marked unread', async () => {
        const { reader, a, newest, newer, late, later } = await newArrivals();

        await mark(reader, late, true);
        await mark(reader, later, false);
        // Marked unread, but from before.
        await mark(reader, await newItem(a, minutes(50)), false);

        expect(idsOf(await listAll(reader, { since, unreadOnly: true }))).toEqual([newest, newer, later]);
    });
});

describe('listItems: order and paging', () => {
    test('newest and oldest across three interleaved feeds, two per page, give the full order with no repeats', async () => {
        const reader = await newUser(testDb.db);
        const feedIds = [await newHealthyFeed('A'), await newHealthyFeed('B'), await newHealthyFeed('C')];

        for (const feedId of feedIds)
            await follow(reader, feedId);

        // Item i is published at minute i, round-robin across the feeds (the first is dated differently from when it was seen).
        const created: string[] = [];

        for (let i = 0; i < 7; i++)
            created.push(await newItem(feedIds[i % 3]!, minutes(100 + i), { publishedAt: minutes(i) }));

        expect(idsOf(await listAll(reader, { limit: 2 }))).toEqual([...created].reverse());
        expect(idsOf(await listAll(reader, { limit: 2, order: 'oldest' }))).toEqual(created);
    });

    test('when the items fill the last page exactly, nextCursor is null: there is never an empty extra page', async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed);

        for (let i = 0; i < 4; i++)
            await newItem(feed, minutes(i));

        const first = await listItems(testDb.db, reader, query({ limit: 2 }), NOW);
        const second = await listItems(testDb.db, reader, query({ limit: 2, cursor: decodeCursor(first.nextCursor!) }), NOW);

        expect(first.items).toHaveLength(2);
        expect(first.nextCursor).not.toBeNull();
        expect(second.items).toHaveLength(2);
        expect(second.nextCursor).toBeNull();
    });

    test('one item per page across 3 feeds × 5 items loses nothing (each feed reads only one page ahead)', async () => {
        const reader = await newUser(testDb.db);
        const created: string[] = [];

        for (let feedNumber = 0; feedNumber < 3; feedNumber++) {
            const feed = await newHealthyFeed(`Feed ${feedNumber}`);

            await follow(reader, feed);

            for (let i = 0; i < 5; i++)
                created.push(await newItem(feed, minutes(feedNumber * 5 + i)));
        }

        expect(idsOf(await listAll(reader, { limit: 1 }))).toEqual([...created].reverse());
    });

    test('items that share a millisecond page in the right order, split by microseconds and then by id', async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed);

        const x = await newItem(feed, '2026-03-01T10:00:00.123457Z', { id: itemId(1) });
        const y = await newItem(feed, '2026-03-01T10:00:00.123456Z', { id: itemId(3) });
        const z = await newItem(feed, '2026-03-01T10:00:00.123456Z', { id: itemId(2) });

        // A cursor rounded to the millisecond (.123) would skip y and z after x, or repeat them.
        expect(idsOf(await listAll(reader, { limit: 1 }))).toEqual([x, y, z]);
        expect(idsOf(await listAll(reader, { limit: 1, order: 'oldest' }))).toEqual([z, y, x]);
    });

    test('marking items read between pages of the unread list never skips or repeats an unread item', async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed);

        // a is the newest: newest first, the unread list starts a, b, c, d, e, f.
        const [f, e, d, c, b, a] = [
            await newItem(feed, minutes(1)),
            await newItem(feed, minutes(2)),
            await newItem(feed, minutes(3)),
            await newItem(feed, minutes(4)),
            await newItem(feed, minutes(5)),
            await newItem(feed, minutes(6)),
        ];

        const page1 = await listItems(testDb.db, reader, query({ unreadOnly: true, limit: 2 }), NOW);

        await mark(reader, b, true);
        await mark(reader, d, true);

        const newer = await newItem(feed, minutes(50));
        const page2 = await listItems(testDb.db, reader, query({ unreadOnly: true, limit: 2, cursor: decodeCursor(page1.nextCursor!) }), NOW);
        const page3 = await listItems(testDb.db, reader, query({ unreadOnly: true, limit: 2, cursor: decodeCursor(page2.nextCursor!) }), NOW);

        expect(idsOf(page1.items)).toEqual([a, b]);
        expect(idsOf(page2.items)).toEqual([c, e]);
        expect(idsOf(page3.items)).toEqual([f]);
        expect(page3.nextCursor).toBeNull();
        expect(idsOf([...page2.items, ...page3.items])).not.toContain(newer);
    });

    test('sortAt is the published date, or when the item was first seen if it has none', async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed);

        const dated = await newItem(feed, minutes(10), { publishedAt: minutes(1) });
        const undated = await newItem(feed, minutes(20));

        const byId = Object.fromEntries((await listItems(testDb.db, reader, query(), NOW)).items.map((item) => [item.id, item]));

        expect(byId[dated]).toMatchObject({ publishedAt: '2026-03-01T10:01:00.000Z', sortAt: '2026-03-01T10:01:00.000Z' });
        expect(byId[undated]).toMatchObject({ publishedAt: null, sortAt: '2026-03-01T10:20:00.000Z' });
    });
});

describe('listItems: what each item looks like', () => {
    test("carries its feed (the reader's title, icon, category, health) and its own fields, but never the full content", async () => {
        const reader = await newUser(testDb.db);
        const category = await newCategory(testDb.db, reader, 'Frontend');
        const feed = await newHealthyFeed('CSS-Tricks', { lastErrorCode: 'timeout' });

        await follow(reader, feed, { categoryId: category, customTitle: 'CSS' });

        const id = await newItem(feed, minutes(1), { title: 'Container queries', isLinkOnly: true, discussionUrl: 'https://news.ycombinator.com/item?id=1' });

        const [item] = (await listItems(testDb.db, reader, query(), NOW)).items;

        expect(item).toEqual({
            id,
            shortId: expect.stringMatching(/^[1-9A-HJ-NP-Za-km-z]{8}$/),
            feed: { id: feed, title: 'CSS', slug: expect.any(String), iconUrl: null, categoryId: category, health: 'error', language: null },
            title: 'Container queries',
            url: `https://site.example/${id}`,
            author: 'Jane Doe',
            summary: 'A short excerpt.',
            imageUrl: null,
            publishedAt: null,
            sortAt: '2026-03-01T10:01:00.000Z',
            firstSeenAt: '2026-03-01T10:01:00.000Z',
            hasFullContent: true,
            isLinkOnly: true,
            discussionUrl: 'https://news.ycombinator.com/item?id=1',
            isRead: false,
        });
        expect(item).not.toHaveProperty('contentHtml');
    });

    test('a feed with no stored icon has iconUrl null', async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Plain');

        await follow(reader, feed);
        await newItem(feed, minutes(1));

        expect((await listItems(testDb.db, reader, query(), NOW)).items[0]!.feed.iconUrl).toBeNull();
    });

    test("an item's imageUrl is a signed thumbnail link", async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Pics');

        await follow(reader, feed);
        await newItem(feed, minutes(1), { imageUrl: 'https://cdn.example/a.jpg' });

        expect((await listItems(testDb.db, reader, query(), NOW)).items[0]!.imageUrl).toBe(proxiedLink('thumbnail', 'https://cdn.example/a.jpg'));
    });

    test("a stored icon gives the icon link with its hash, under the reader's title", async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Smashing', { iconHash: 'abc123' });

        await follow(reader, feed);
        await newItem(feed, minutes(1));

        const [item] = (await listItems(testDb.db, reader, query(), NOW)).items;

        expect(item!.feed).toMatchObject({ title: 'Smashing', iconUrl: iconLink(feed, 'abc123'), health: 'active' });
    });

    // It becomes the text's `lang`, so a feed's free text there says nothing rather than something wrong.
    test.each([
        ['fr', 'fr'],
        ['en-us', 'en-us'],
        [' pt_BR ', 'pt-BR'],
        ['zh-Hant-TW', 'zh-Hant-TW'],
        ['English', null],
        ['en, fr', null],
        ['', null],
        [null, null],
    ])("the feed's language %p comes with its articles as %p", async (stored, language) => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed', { language: stored });

        await follow(reader, feed);

        const id = await newItem(feed, minutes(1));

        expect((await listItems(testDb.db, reader, query(), NOW)).items[0]?.feed.language).toBe(language);
        expect((await getItem(testDb.db, reader, { id }, EVERYTHING, NOW)).item.feed.language).toBe(language);
    });
});

describe('countItems', () => {
    test('a reader with nothing gets zeros and empty lists', async () => {
        expect(await countItems(testDb.db, await newUser(testDb.db))).toEqual({ total: { items: 0, unread: 0 }, categories: [], feeds: [] });
    });

    test('lists every category in sidebar order with zeros included, then Uncategorized only when a feed has no category', async () => {
        const reader = await newUser(testDb.db);
        const second = await newCategory(testDb.db, reader, 'Second', 2);
        const first = await newCategory(testDb.db, reader, 'First', 1);
        const empty = await newCategory(testDb.db, reader, 'Empty', 3);
        const [a, b, quiet] = [await newHealthyFeed('A'), await newHealthyFeed('B'), await newHealthyFeed('Quiet')];

        await follow(reader, a, { categoryId: first });
        await follow(reader, b);
        await follow(reader, quiet, { categoryId: second });
        await newItem(a, minutes(1));
        await newItem(a, minutes(2));
        await newItem(b, minutes(3));

        const counts = await countItems(testDb.db, reader);

        expect(counts.categories).toEqual([
            { categoryId: first, items: 2, unread: 2 },
            { categoryId: second, items: 0, unread: 0 },
            { categoryId: empty, items: 0, unread: 0 },
            { categoryId: null, items: 1, unread: 1 },
        ]);
        expect(counts.total).toEqual({ items: 3, unread: 3 });
        expect(counts.feeds).toContainEqual({ feedId: quiet, categoryId: second, items: 0, unread: 0 });
        expect(counts.feeds).toHaveLength(3);
    });

    test('without feeds outside a category, there is no Uncategorized entry', async () => {
        const reader = await newUser(testDb.db);
        const category = await newCategory(testDb.db, reader, 'Only');
        const feed = await newHealthyFeed('A');

        await follow(reader, feed, { categoryId: category });

        expect((await countItems(testDb.db, reader)).categories).toEqual([{ categoryId: category, items: 0, unread: 0 }]);
    });

    test("another reader's feeds and marks never count", async () => {
        const [ada, grace] = [await newUser(testDb.db), await newUser(testDb.db)];
        const shared = await newHealthyFeed('Shared');
        const gracesOwn = await newHealthyFeed("Grace's own");

        await follow(ada, shared);
        await follow(grace, shared);
        await follow(grace, gracesOwn);

        const item = await newItem(shared, minutes(1));

        await newItem(gracesOwn, minutes(2));
        await mark(grace, item, true);

        expect(await countItems(testDb.db, ada)).toEqual({
            total: { items: 1, unread: 1 },
            categories: [{ categoryId: null, items: 1, unread: 1 }],
            feeds: [{ feedId: shared, categoryId: null, items: 1, unread: 1 }],
        });
    });

    test('for every scope, the counts equal what paging through the list returns', async () => {
        const [ada, grace] = [await newUser(testDb.db), await newUser(testDb.db)];
        const category = await newCategory(testDb.db, ada, 'Design');
        const [cutFeed, markedFeed, looseFeed] = [await newHealthyFeed('Cut'), await newHealthyFeed('Marked'), await newHealthyFeed('Loose')];

        await follow(ada, cutFeed, { categoryId: category, readCutoff: minutes(5) });
        await follow(ada, markedFeed, { categoryId: category });
        await follow(ada, looseFeed);
        await follow(grace, looseFeed);

        const cutItems = [];

        for (let i = 0; i < 8; i++)
            cutItems.push(await newItem(cutFeed, minutes(i)));

        const markedItems = [];

        for (let i = 0; i < 5; i++)
            markedItems.push(await newItem(markedFeed, minutes(i)));

        const looseItems = [await newItem(looseFeed, minutes(1)), await newItem(looseFeed, minutes(2))];

        await mark(ada, cutItems[1]!, false);
        await mark(ada, cutItems[7]!, true);
        await mark(ada, markedItems[0]!, true);
        await mark(ada, markedItems[1]!, false);
        await mark(grace, looseItems[0]!, true);

        const counts = await countItems(testDb.db, ada);
        const scopes: [ItemListQuery['scope'], { items: number; unread: number }][] = [
            [{ kind: 'all' }, counts.total],
            [{ kind: 'category', categoryId: category }, counts.categories.find((entry) => entry.categoryId === category)!],
            [{ kind: 'category', categoryId: null }, counts.categories.find((entry) => entry.categoryId === null)!],
            ...counts.feeds.map((entry): [ItemListQuery['scope'], typeof entry] => [{ kind: 'feed', feedId: entry.feedId }, entry]),
        ];

        // Unread: Cut 3 (minutes 5-7) + 1 marked unread - 1 marked read; Marked 5 - 1 marked read; Loose 2 (Grace's mark is hers).
        expect(counts.total).toEqual({ items: 15, unread: 9 });

        for (const [scope, expected] of scopes) {
            expect((await listAll(ada, { scope, limit: 3 })).length).toBe(expected.items);
            expect((await listAll(ada, { scope, limit: 3, unreadOnly: true })).length).toBe(expected.unread);
        }
    });
});

describe('getItem', () => {
    test('returns the item with its full content, and opening it does not change any read state', async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed);

        const id = await newItem(feed, minutes(1), { title: 'Full article' });
        const readStatesBefore = await testDb.db.select().from(itemReadStates);

        const { item } = await getItem(testDb.db, reader, { id: id }, EVERYTHING, NOW);

        expect(item).toMatchObject({
            id,
            title: 'Full article',
            contentHtml: '<p>The whole article.</p>',
            updatedAt: null,
            readingMinutes: 1,
            isRead: false,
            feed: { id: feed, title: 'Feed', iconUrl: null, categoryId: null, health: 'active', language: null },
        });
        expect(await testDb.db.select().from(itemReadStates)).toEqual(readStatesBefore);
    });

    test.each([
        ['a "Comments" link (Hacker News)', '<a href="https://news.ycombinator.com/item?id=1">Comments</a>'],
        ['nothing', ''],
    ])('an item whose feed sent %s shows no text from the web page', async (_name, contentHtml) => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed);

        const id = await newItem(feed, minutes(1), { contentHtml, summary: 'A blurb read from the web page.', hasFullContent: false });
        const { item } = await getItem(testDb.db, reader, { id: id }, EVERYTHING, NOW);

        expect(item.contentHtml).not.toContain('A blurb read from the web page.');
        expect(item.summary).toBe('A blurb read from the web page.');
    });

    test('says whether the article has anything to read, judged on the body it sends, not the stored flag', async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed);

        // Stored before the flag existed (not backfilled): the reader still knows.
        const linkOnly = await newItem(feed, minutes(1), { contentHtml: '<a href="https://news.ycombinator.com/item?id=1">Comments</a>' });
        const article = await newItem(feed, minutes(2), { isLinkOnly: true });

        expect((await getItem(testDb.db, reader, { id: linkOnly }, EVERYTHING, NOW)).item.isLinkOnly).toBe(true);
        expect((await getItem(testDb.db, reader, { id: article }, EVERYTHING, NOW)).item.isLinkOnly).toBe(false);
    });

    test('a picture opened before comes with its size, so the text keeps its place', async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed);

        const id = await newItem(feed, minutes(1), { contentHtml: '<p>Text</p><img src="https://cdn.example/seen.png">' });
        const open = async () => (await getItem(testDb.db, reader, { id }, EVERYTHING, NOW)).item.contentHtml;

        expect(await open()).not.toContain('width=');
        await testDb.db.insert(imageSizes).values({ sourceHash: hashSource('https://cdn.example/seen.png'), width: 800, height: 400 });
        expect(await open()).toMatch(/<img [^>]*width="800" height="400"/);
    });

    test("getItem rewrites the article's images, so no original address is in the response", async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed);

        const id = await newItem(feed, minutes(1), {
            imageUrl: 'https://cdn.example/lead.jpg',
            contentHtml: '<p><img src="https://cdn.example/a.png"><img src="https://cdn.example/b.png"></p>',
        });
        const { item } = await getItem(testDb.db, reader, { id: id }, EVERYTHING, NOW);

        const json = JSON.stringify(item);

        // The signed links carry the source address percent-encoded (`https%3A%2F%2Fcdn.example`); a raw one would be a leak.
        expect(json).not.toMatch(/\/\/cdn\.example/);
        // The lead image's thumbnail, and a full and a still link for each of the two images.
        expect(json.match(/localhost:4000\/api\/images\//g)).toHaveLength(5);
    });

    test("getItem cleans the article against its own page: a heading's link to it loses the link", async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed);

        const id = crypto.randomUUID();

        await newItem(feed, minutes(1), { id, contentHtml: `<h2><a href="https://site.example/${id}#setup">Setup</a></h2><p>The whole article.</p>` });

        const { item } = await getItem(testDb.db, reader, { id: id }, EVERYTHING, NOW);

        expect(item.contentHtml).toBe('<h2>Setup</h2><p>The whole article.</p>');
    });

    test("getItem drops the blocks the item's feed repeats in every article", async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed);
        await testDb.db.update(feeds).set({ repeatedBlocks: ['support our newsroom.'] }).where(eq(feeds.id, feed));

        const id = await newItem(feed, minutes(1), { contentHtml: '<p>The whole article, its own reporting at length.</p><p>Support our newsroom.</p>' });
        const { item } = await getItem(testDb.db, reader, { id: id }, EVERYTHING, NOW);

        expect(item.contentHtml).toBe('<p>The whole article, its own reporting at length.</p>');
    });

    test("getItem describes images with the alt text read from the item's page", async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed);

        const contentHtml = '<p>The whole article, its own reporting at length.</p><img src="https://cdn.test/chart.png">';
        const id = await newItem(feed, minutes(1), { contentHtml, imageAlts: { chart: 'Sales by year' } });
        const { item } = await getItem(testDb.db, reader, { id: id }, EVERYTHING, NOW);

        expect(item.contentHtml).toContain('alt="Sales by year"');
    });

    describe('an article body with no text', () => {
        async function openWith(contentHtml: string, summary: string) {
            const reader = await newUser(testDb.db);
            const feed = await newHealthyFeed('Feed');

            await follow(reader, feed);

            const id = await newItem(feed, minutes(1), { contentHtml, summary });

            return (await getItem(testDb.db, reader, { id: id }, EVERYTHING, NOW)).item.contentHtml;
        }

        test('gets no summary in front: it may have come from the web page', async () => {
            expect(await openWith('<p><img src="https://cdn.example/a.png"></p>', 'A dek about plans.')).not.toContain('A dek about plans.');
        });

        test('a body with text is left as it is', async () => {
            expect(await openWith('<p>The whole article.</p>', 'A dek.')).toBe('<p>The whole article.</p>');
        });

        test('with no summary either, it stays empty', async () => {
            expect(await openWith('', '')).toBe('');
        });
    });

    test('shows the reader their own read state for the item', async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed, { readCutoff: minutes(10) });

        const id = await newItem(feed, minutes(1));

        expect((await getItem(testDb.db, reader, { id: id }, EVERYTHING, NOW)).item.isRead).toBe(true);
    });

    test('an item of a feed the reader does not follow, has unfollowed, or that does not exist → the same 404 item_not_found', async () => {
        const [ada, grace] = [await newUser(testDb.db), await newUser(testDb.db)];
        const gracesFeed = await newHealthyFeed("Grace's feed");
        const unfollowed = await newHealthyFeed('Unfollowed');

        await follow(grace, gracesFeed);
        await follow(ada, unfollowed);

        const gracesItem = await newItem(gracesFeed, minutes(1));
        const oldItem = await newItem(unfollowed, minutes(2));

        await testDb.db.delete(subscriptions).where(eq(subscriptions.userId, ada));

        for (const id of [gracesItem, oldItem, SAMPLE_UUID]) {
            const err = await httpErrorFrom(getItem(testDb.db, ada, { id: id }, EVERYTHING, NOW));

            expect(err).toMatchObject({ status: 404, code: 'item_not_found', message: 'Item not found' });
        }
    });
});

describe('getItem: an item whose feed sends only the opening', () => {
    afterEach(() => {
        spyOn(https, 'get').mockRestore();
        spyOn(http, 'get').mockRestore();
    });

    test('shows that opening, still marked as a preview, and never downloads its page', async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed);

        const id = await newItem(feed, minutes(1), { hasFullContent: false, contentHtml: '<p>The opening.</p>' });
        const downloads = [spyOn(https, 'get'), spyOn(http, 'get')];

        const { item } = await getItem(testDb.db, reader, { id: id }, EVERYTHING, NOW);

        expect(item).toMatchObject({ hasFullContent: false, contentHtml: '<p>The opening.</p>' });
        expect(item).not.toHaveProperty('contentSource');

        for (const download of downloads)
            expect(download).not.toHaveBeenCalled();
    });
});

describe('getItem: neighbours', () => {
    // A reader following one feed filed in "Design" with three items, A < B < C by time.
    async function designReader() {
        const reader = await newUser(testDb.db);
        const category = await newCategory(testDb.db, reader, 'Design');
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed, { categoryId: category });

        const [a, b, c] = [await newItem(feed, minutes(1)), await newItem(feed, minutes(2)), await newItem(feed, minutes(3))];

        return { reader, category, feed, a, b, c, scope: { kind: 'category', categoryId: category } as ItemScope };
    }

    test('in a category, newer and older are the items next to it, newest first', async () => {
        const { reader, a, b, c, scope } = await designReader();

        const { newer, older } = await getItem(testDb.db, reader, { id: b }, scope, NOW);

        expect(newer).toMatchObject({ id: c, sortAt: expect.any(String), feed: { title: 'Feed' } });
        expect(older).toMatchObject({ id: a, sortAt: expect.any(String), feed: { title: 'Feed' } });
    });

    test('the newest has no newer and the oldest no older', async () => {
        const { reader, a, c, scope } = await designReader();

        expect((await getItem(testDb.db, reader, { id: c }, scope, NOW)).newer).toBeNull();
        expect((await getItem(testDb.db, reader, { id: a }, scope, NOW)).older).toBeNull();
    });

    test('items with the same time step through once each', async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed);
        await newItem(feed, minutes(1), { id: itemId(1) });
        await newItem(feed, minutes(1), { id: itemId(2) });
        await newItem(feed, minutes(1), { id: itemId(3) });

        const listed = idsOf(await listAll(reader));
        const walked = [listed[0]!];

        for (let step = 0; step < 5; step++) {
            const { older } = await getItem(testDb.db, reader, { id: walked.at(-1)! }, EVERYTHING, NOW);

            if (!older)
                break;

            walked.push(older.id);
        }

        expect(walked).toEqual(listed);
        expect(walked).toHaveLength(3);
    });

    test('all-items scope crosses feeds', async () => {
        const reader = await newUser(testDb.db);
        const [feedA, feedB] = [await newHealthyFeed('A'), await newHealthyFeed('B')];

        await follow(reader, feedA);
        await follow(reader, feedB);
        await newItem(feedA, minutes(1));
        await newItem(feedB, minutes(2));
        await newItem(feedA, minutes(3));
        await newItem(feedB, minutes(4));

        const listed = await listAll(reader);
        const { newer, older } = await getItem(testDb.db, reader, { id: listed[1]!.id }, EVERYTHING, NOW);

        expect(newer?.id).toBe(listed[0]!.id);
        expect(older?.id).toBe(listed[2]!.id);
        expect([newer?.feed.title, older?.feed.title]).toEqual([listed[0]!.feed.title, listed[2]!.feed.title]);
        expect(listed[1]!.feed.title).not.toBe(newer?.feed.title);
    });

    test("each neighbour carries the reader's read state, as list rows do", async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed);
        await newItem(feed, minutes(1));
        await newItem(feed, minutes(2));
        await newItem(feed, minutes(3));

        const listed = await listAll(reader);

        await testDb.db.insert(itemReadStates).values({ userId: reader, itemId: listed[0]!.id, isRead: true });

        const { newer, older } = await getItem(testDb.db, reader, { id: listed[1]!.id }, EVERYTHING, NOW);

        expect([newer?.isRead, older?.isRead]).toEqual([true, false]);
    });

    test('an item not in the requested category comes back with both neighbours null', async () => {
        const { reader, b } = await designReader();
        const other = await newCategory(testDb.db, reader, 'Other');

        const response = await getItem(testDb.db, reader, { id: b }, { kind: 'category', categoryId: other }, NOW);

        expect(response).toMatchObject({ item: { id: b }, newer: null, older: null });
    });

    test('Uncategorized works', async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed);

        const [a, b] = [await newItem(feed, minutes(1)), await newItem(feed, minutes(2))];

        expect(await getItem(testDb.db, reader, { id: a }, { kind: 'category', categoryId: null }, NOW)).toMatchObject({ newer: { id: b }, older: null });
    });

    test.each([
        ['a feed the reader does not follow', 'feed_not_found'],
        ["another reader's category", 'category_not_found'],
        ['a category that does not exist', 'category_not_found'],
    ])('%s → 404 %s, even though the item is theirs', async (name, code) => {
        const { reader, a } = await designReader();
        const stranger = await newUser(testDb.db);
        const scope: ItemScope =
            code === 'feed_not_found'
                ? { kind: 'feed', feedId: await newHealthyFeed('Unfollowed') }
                : { kind: 'category', categoryId: name.startsWith('another') ? await newCategory(testDb.db, stranger, 'Theirs') : SAMPLE_UUID };

        expect(await httpErrorFrom(getItem(testDb.db, reader, { id: a }, scope, NOW))).toMatchObject({ status: 404, code });
    });

    test("another reader's item → 404 item_not_found, before the scope is checked", async () => {
        const { a, scope } = await designReader();
        const stranger = await newUser(testDb.db);

        expect(await httpErrorFrom(getItem(testDb.db, stranger, { id: a }, scope, NOW))).toMatchObject({ status: 404, code: 'item_not_found' });
    });
});

describe('listItems: asOf', () => {
    test('asOf is Postgres\'s time when the page was read', async () => {
        const reader = await newUser(testDb.db);
        const before = Date.now();

        const page = await listItems(testDb.db, reader, query(), NOW);

        expect(Date.parse(page.asOf)).toBeGreaterThanOrEqual(before);
        expect(Date.parse(page.asOf)).toBeLessThanOrEqual(Date.now());
    });
});

describe('how many queries each call makes', () => {
    test('a list page is two queries (the page and Postgres\'s clock), whatever the number of feeds; an empty filtered page adds one ownership check, and a feed\'s first page one for hasPictures', async () => {
        const reader = await newUser(testDb.db);
        const quietFeed = await newHealthyFeed('Quiet');

        await follow(reader, quietFeed);

        for (let i = 0; i < 5; i++) {
            const feed = await newHealthyFeed(`Feed ${i}`);

            await follow(reader, feed);
            await newItem(feed, minutes(i));
        }

        testDb.queries.length = 0;
        await listItems(testDb.db, reader, query(), NOW);
        expect(testDb.queries).toHaveLength(2);

        testDb.queries.length = 0;
        await listItems(testDb.db, reader, query({ scope: { kind: 'feed', feedId: quietFeed } }), NOW);
        expect(testDb.queries).toHaveLength(4);
    });

    test('a feed the reader doesn\'t follow answers 404 before the pictures query: page, clock and ownership only', async () => {
        const reader = await newUser(testDb.db);
        const stranger = await newHealthyFeed('Not followed');

        await newItem(stranger, minutes(1), { imageUrl: 'https://site.example/a.jpg' });

        testDb.queries.length = 0;
        await expect(listItems(testDb.db, reader, query({ scope: { kind: 'feed', feedId: stranger } }), NOW)).rejects.toThrow();
        expect(testDb.queries).toHaveLength(3);
    });

    test('counts are two queries and one item is three: itself and its two neighbours', async () => {
        const reader = await newUser(testDb.db);
        const feed = await newHealthyFeed('Feed');

        await follow(reader, feed);

        const id = await newItem(feed, minutes(1));

        testDb.queries.length = 0;
        await countItems(testDb.db, reader);
        expect(testDb.queries).toHaveLength(2);

        testDb.queries.length = 0;
        await getItem(testDb.db, reader, { id: id }, EVERYTHING, NOW);
        expect(testDb.queries).toHaveLength(3);
    });
});
