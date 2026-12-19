import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { eq, sql } from 'drizzle-orm';
import { backfillLinkOnly, setLinkOnlyIfUnchanged } from '../../../src/modules/items/items.backfill';
import { items } from '../../../src/modules/items/items.schema';
import { newFeed } from '../../helpers/factories';
import { createTestDb } from '../../helpers/test-db';

const COMMENTS = '<a href="https://news.ycombinator.com/item?id=1">Comments</a>';
let testDb: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
    testDb = await createTestDb();
});

afterAll(async () => {
    await testDb.close();
});

beforeEach(async () => {
    await testDb.db.execute(sql`truncate table feeds cascade`);
});

// An item stored with this body and flag.
async function newItem(feedId: string, contentHtml: string, isLinkOnly = false): Promise<string> {
    const id = crypto.randomUUID();

    await testDb.db.insert(items).values({ id, feedId, guid: id, title: 'T', summary: '', contentHtml, hasFullContent: false, isLinkOnly, contentHash: 'hash' });

    return id;
}

async function flagOf(id: string): Promise<boolean> {
    const [row] = await testDb.db.select({ isLinkOnly: items.isLinkOnly }).from(items).where(eq(items.id, id));

    return row!.isLinkOnly;
}

describe('backfillLinkOnly', () => {
    test('flags items with nothing to read, and unflags ones an older rule got wrong', async () => {
        const feed = await newFeed(testDb.db);
        const linkOnly = await newItem(feed, COMMENTS);
        const article = await newItem(feed, '<p>The whole article.</p>', true);
        const right = await newItem(feed, '', true);

        expect(await backfillLinkOnly(testDb.db, { apply: true })).toEqual({ checked: 3, changed: 2 });
        expect([await flagOf(linkOnly), await flagOf(article), await flagOf(right)]).toEqual([true, false, true]);
    });

    test('a dry run counts the changes and writes nothing', async () => {
        const feed = await newFeed(testDb.db);
        const linkOnly = await newItem(feed, COMMENTS);

        expect(await backfillLinkOnly(testDb.db, { apply: false })).toEqual({ checked: 1, changed: 1 });
        expect(await flagOf(linkOnly)).toBe(false);
    });

    test('a second run changes nothing', async () => {
        const feed = await newFeed(testDb.db);

        await newItem(feed, COMMENTS);
        await backfillLinkOnly(testDb.db, { apply: true });

        expect(await backfillLinkOnly(testDb.db, { apply: true })).toEqual({ checked: 1, changed: 0 });
    });

    test("a row a refresh rewrote since it was read keeps the refresh's flag, and isn't counted", async () => {
        const feed = await newFeed(testDb.db);
        const id = await newItem(feed, COMMENTS);

        expect(await setLinkOnlyIfUnchanged(testDb.db, { id, contentHash: 'read before the refresh' }, true)).toBe(false);
        expect(await flagOf(id)).toBe(false);
        expect(await setLinkOnlyIfUnchanged(testDb.db, { id, contentHash: 'hash' }, true)).toBe(true);
        expect(await flagOf(id)).toBe(true);
    });

    test('an empty table is checked in one read', async () => {
        expect(await backfillLinkOnly(testDb.db, { apply: true })).toEqual({ checked: 0, changed: 0 });
    });

    test('walks every batch', async () => {
        const feed = await newFeed(testDb.db);
        const ids = [await newItem(feed, COMMENTS), await newItem(feed, COMMENTS), await newItem(feed, COMMENTS)];

        expect(await backfillLinkOnly(testDb.db, { apply: true, batchSize: 2 })).toEqual({ checked: 3, changed: 3 });
        expect(await Promise.all(ids.map(flagOf))).toEqual([true, true, true]);
    });
});
