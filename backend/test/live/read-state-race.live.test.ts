// Two-tab rules that need real Postgres (PGlite has one connection): an item write waits for a mark-all on its feed, a
// batch move into a category waits for its delete before locking any feed, and catalogue follows and category undos take
// turns (they use the database's own catalogue: bun run seed:guest --apply). Local Docker db only, never Neon:
//   LIVE_FEEDS=1 RACE_TEST_DATABASE_URL=postgres://frontpage:frontpage@localhost:5432/frontpage bun run test:live

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { and, eq, gte, inArray, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { Database } from '../../src/db';
import * as schema from '../../src/db/schema';
import { categories, feeds, items, starterFeeds, subscriptions, users } from '../../src/db/schema';
import { ConflictError } from '../../src/errors';
import { hasCode } from '../../src/lib/error-code';
import { takeLibraryLock } from '../../src/modules/categories/categories.queries';
import { deleteCategories, restoreCategories } from '../../src/modules/categories/categories.batch';
import { createCategory, reorderCategories } from '../../src/modules/categories/categories.service';
import { applyPermanentRedirect } from '../../src/modules/feeds/feeds.merge';
import { markAllRead, setItemsRead } from '../../src/modules/items/items.read-state';
import { getItem } from '../../src/modules/items/items.service';
import { moveSubscriptions, removeSubscriptions } from '../../src/modules/subscriptions/subscriptions.batch';
import { followCatalogueFeeds } from '../../src/modules/subscriptions/subscriptions.catalogue';
import { settleFirstDownload } from '../../src/modules/subscriptions/subscriptions.queries';
import { updateSubscription } from '../../src/modules/subscriptions/subscriptions.service';
import { httpErrorFrom } from '../helpers/errors';
import { newCategory, newFeed, newUser, uniqueSlug } from '../helpers/factories';

const DATABASE_URL = process.env.RACE_TEST_DATABASE_URL ?? '';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);
const LOCK_WAIT_TIMEOUT_MS = 5000;
const POLL_MS = 20;
const WAITING_ON_LOCKS = `select count(*)::int as waiting from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`;

describe.skipIf(!process.env.LIVE_FEEDS)('live: two tabs on real Postgres', () => {
    let pool: Pool;

    beforeAll(() => {
        if (!DATABASE_URL)
            return;

        if (!LOCAL_HOSTS.has(new URL(DATABASE_URL).hostname))
            throw new Error('RACE_TEST_DATABASE_URL must point at the local Docker Postgres (localhost), never Neon');

        pool = new Pool({ connectionString: DATABASE_URL, max: 3 });
    });

    afterAll(async () => {
        await pool?.end();
    });

    test.skipIf(!DATABASE_URL)('an item marked unread during a mark-all waits for it, and ends unread (last write wins)', async () => {
        await withReaderAndItem(async (db, reader, itemId) => {
            // Tab A: a mark-all that has moved the cutoff but not committed yet. Tab B: marks the item unread meanwhile.
            await expectWriteToWaitFor('update subscriptions set read_cutoff = now() where user_id = $1', reader, () =>
                setItemsRead(db, reader, { itemIds: [itemId], isRead: false }),
            );

            expect((await getItem(db, reader, { id: itemId }, { kind: 'all' })).item.isRead).toBe(false);
        });
    });

    test.skipIf(!DATABASE_URL)('two item writes to the same feed take turns, so they can\'t deadlock on its marks', async () => {
        await withReaderAndItem(async (db, reader, itemId) => {
            // Tab A holds the weakest lock another write could; tab B must still wait for it.
            await expectWriteToWaitFor('select id from subscriptions where user_id = $1 for share', reader, () =>
                setItemsRead(db, reader, { itemIds: [itemId], isRead: true }),
            );
        });
    });

    // A catalogue feed followed before its first download: storing that moves every follower's cutoff. Each reader follows two
    // such feeds, and marks all as read as both arrive.
    test.skipIf(!DATABASE_URL)('first downloads and mark-alls never deadlock, and no follower\'s cutoff is left before the articles', async () => {
        const db = drizzle({ client: pool, schema });
        const readers = [await newUser(db), await newUser(db), await newUser(db)];

        // As ingestFeed stores one.
        const download = (feedId: string) => db.transaction(async (tx) => {
            const common = { feedId, summary: '', contentHtml: '', hasFullContent: false, contentHash: 'race', firstSeenAt: sql`clock_timestamp()` };
            const posts = Array.from({ length: 15 }, (_, post) => ({ ...common, guid: `${post}`, title: `Post ${post}` }));

            await tx.update(feeds).set({ title: 'Race' }).where(eq(feeds.id, feedId));
            await tx.insert(items).values(posts);
            await settleFirstDownload(tx, feedId);
        });

        try {
            for (let round = 0; round < 30; round++) {
                const feedIds = [await newFeed(db), await newFeed(db)];

                const follows = readers.flatMap((userId) => feedIds.map((feedId) => ({ userId, feedId, slug: uniqueSlug(), readCutoff: new Date() })));

                await db.insert(subscriptions).values(follows);
                await Promise.all([...feedIds.map(download), ...readers.map((reader) => markAllRead(db, reader, { scope: { kind: 'all' }, asOf: null }))]);

                const uncovered = await db.select({ id: items.id }).from(items).innerJoin(subscriptions, eq(subscriptions.feedId, items.feedId))
                    .where(and(inArray(items.feedId, feedIds), gte(items.firstSeenAt, subscriptions.readCutoff)));

                expect(uncovered).toEqual([]);
                await db.delete(subscriptions).where(inArray(subscriptions.feedId, feedIds));
                await db.delete(feeds).where(inArray(feeds.id, feedIds));
            }
        } finally {
            await db.delete(users).where(inArray(users.id, readers));
        }
    }, 30_000);

    test.skipIf(!DATABASE_URL)('a move into a category waits for its delete before locking any feed, so they can\'t deadlock; then 404', async () => {
        await withReaderCategoryAndFeeds(async (db, reader, categoryId, subscriptionIds) => {
            // Tab A: a category delete that has taken its first lock (deleteCategories locks the category, then its feeds).
            const deleting = await pool.connect();
            let moving: Promise<void> | undefined;

            try {
                await deleting.query('begin');
                await deleting.query('select id from categories where id = $1 for update', [categoryId]);

                // Tab B: moves two feeds into it.
                moving = moveSubscriptions(db, reader, { ids: subscriptionIds, categoryId });

                expect(await isBlockedOnLock(pool, moving)).toBe(true);
                // The point of the lock order: while it waits, it holds none of the feeds a delete would want next.
                expect(await canLockAtOnce(pool, subscriptionIds)).toBe(true);

                await deleting.query('delete from categories where id = $1', [categoryId]);
            } finally {
                await deleting.query('commit');
                deleting.release();
            }

            expect(await httpErrorFrom(moving!)).toMatchObject({ status: 404, code: 'category_not_found' });

            const stored = await db.select({ categoryId: subscriptions.categoryId }).from(subscriptions).where(eq(subscriptions.userId, reader));

            expect(stored).toEqual([{ categoryId: null }, { categoryId: null }]);
        });
    });

    test.skipIf(!DATABASE_URL)('filing one feed waits for its category\'s delete before locking the feed, so they can\'t deadlock; then 404', async () => {
        await withReaderCategoryAndFeeds(async (db, reader, categoryId, subscriptionIds) => {
            const deleting = await pool.connect();
            let filing: Promise<unknown> | undefined;

            try {
                await deleting.query('begin');
                await deleting.query('select id from categories where id = $1 for update', [categoryId]);

                filing = updateSubscription(db, reader, subscriptionIds[0]!, { categoryId });

                expect(await isBlockedOnLock(pool, filing)).toBe(true);
                expect(await canLockAtOnce(pool, subscriptionIds)).toBe(true);

                await deleting.query('delete from categories where id = $1', [categoryId]);
            } finally {
                await deleting.query('commit');
                deleting.release();
            }

            expect(await httpErrorFrom(filing!)).toMatchObject({ status: 404, code: 'category_not_found' });
        });
    });

    test.skipIf(!DATABASE_URL)('a merge waits for an account being deleted before locking its subscriptions, so they can\'t deadlock', async () => {
        const db = drizzle({ client: pool, schema });
        const reader = await newUser(db);
        const from = `http://${crypto.randomUUID()}.example/feed`;
        const to = from.replace('http:', 'https:');
        const feedId = await newFeed(db, { url: from });

        await newFeed(db, { url: to });

        const [subscription] = await db.insert(subscriptions).values({ userId: reader, feedId, slug: uniqueSlug() }).returning({ id: subscriptions.id });
        const deleting = await pool.connect();
        let merging: Promise<unknown> | undefined;

        try {
            // Tab A: an account delete that has locked the account; its subscriptions come next.
            await deleting.query('begin');
            await deleting.query('select id from users where id = $1 for update', [reader]);

            merging = db.transaction((tx) => applyPermanentRedirect(tx, feedId, from, { from, to, permanent: true }));

            expect(await isBlockedOnLock(pool, merging)).toBe(true);
            expect(await canLockAtOnce(pool, [subscription!.id])).toBe(true);
            await deleting.query('delete from users where id = $1', [reader]);
        } finally {
            await deleting.query('commit');
            deleting.release();
        }

        await merging;
        await db.delete(feeds).where(inArray(feeds.url, [from, to]));
    });

    test.skipIf(!DATABASE_URL)('undoing category deletes while another tab reorders never deadlocks', async () => {
        const db = drizzle({ client: pool, schema });
        const reader = await newUser(db);

        try {
            for (let i = 0; i < 20; i++)
                await createCategory(db, reader, { name: `Category ${i}`, color: null });

            for (let round = 0; round < 30; round++) {
                const own = await db.select({ id: categories.id }).from(categories).where(eq(categories.userId, reader)).orderBy(categories.position);
                const ids = own.map((row) => row.id);
                const { undo } = await deleteCategories(db, reader, ids.slice(0, 5));
                const results = await Promise.allSettled([restoreCategories(db, reader, undo!), reorderCategories(db, reader, ids.slice(5).reverse())]);

                // The reorder may find a category back and answer 409; a deadlock would be a Postgres error.
                expect(results[0].status).toBe('fulfilled');
                expect(results[1].status === 'fulfilled' || results[1].reason instanceof ConflictError).toBe(true);
            }
        } finally {
            await db.delete(users).where(eq(users.id, reader));
        }
    }, 30_000);

    test.skipIf(!DATABASE_URL)('a follow waits for the category another tab is adding, then puts the feed in that one', async () => {
        await withReaderAndCatalogue(async (db, reader, feedIds) => {
            let followed: Awaited<ReturnType<typeof followCatalogueFeeds>> | undefined;

            await expectWriteToWaitFor("insert into categories (user_id, name, slug, position) values ($1, 'science', 'science', 0)", reader, async () => {
                followed = await followCatalogueFeeds(db, reader, { feedIds });
            });

            const own = await db.select({ id: categories.id, name: categories.name }).from(categories).where(eq(categories.userId, reader));

            expect(own.map((category) => category.name).sort()).toEqual(['Travel', 'science']);
            expect(followed?.newCategoryIds).toEqual(own.filter((category) => category.name === 'Travel').map((category) => category.id));
        });
    });

    test.skipIf(!DATABASE_URL)('the same feeds followed three times at once, in different orders: all succeed, each feed and category is there once', async () => {
        await withReaderAndCatalogue(async (db, reader, feedIds) => {
            const orders = [feedIds, [...feedIds].reverse(), feedIds];
            const answers = await Promise.all(orders.map((order) => followCatalogueFeeds(db, reader, { feedIds: order })));

            expect(answers.map((answer) => answer.subscriptions.map((subscription) => subscription.feedId))).toEqual(orders);
            expect(answers.flatMap((answer) => answer.newCategoryIds)).toHaveLength(2);
            expect(await db.$count(subscriptions, eq(subscriptions.userId, reader))).toBe(feedIds.length);
            expect(await db.$count(categories, eq(categories.userId, reader))).toBe(2);
        });
    });

    test.skipIf(!DATABASE_URL)('two topics followed at once get a place each in the list', async () => {
        await withReaderAndCatalogue(async (db, reader, feedIds) => {
            // The first is a Science feed, the last a Travel one.
            await Promise.all([feedIds.at(0)!, feedIds.at(-1)!].map((feedId) => followCatalogueFeeds(db, reader, { feedIds: [feedId] })));

            const own = await db.select({ position: categories.position }).from(categories).where(eq(categories.userId, reader)).orderBy(categories.position);

            expect(own).toEqual([{ position: 0 }, { position: 1 }]);
        });
    });

    test.skipIf(!DATABASE_URL)('a follow and a category undo wait their turn before adding anything, so they can\'t deadlock on the names', async () => {
        await withReaderAndCatalogue(async (db, reader, feedIds) => {
            // Without the lock, the follow would add Science, then wait for Travel.
            await expectTurnsWith(db, reader, ['Travel', 'Science'], () => followCatalogueFeeds(db, reader, { feedIds }));

            const own = await db.select({ id: categories.id }).from(categories).where(eq(categories.userId, reader)).orderBy(categories.position);
            const { undo } = await deleteCategories(db, reader, own.map((category) => category.id));

            // The undo puts the last one back first, which is Science here.
            await expectTurnsWith(db, reader, ['Travel', 'Science'], () => restoreCategories(db, reader, undo!));

            expect(await db.$count(categories, eq(categories.userId, reader))).toBe(2);
        });
    });

    test.skipIf(!DATABASE_URL)('undoing a follow waits for a feed another tab is moving into its category, then keeps that category', async () => {
        await withReaderAndCatalogue(async (db, reader, feedIds) => {
            const science = await followCatalogueFeeds(db, reader, { feedIds: feedIds.slice(0, 1) });
            const travel = await followCatalogueFeeds(db, reader, { feedIds: feedIds.slice(-1) });
            const [categoryId] = science.newCategoryIds;
            const moved = travel.subscriptions[0]!.id;

            await expectWriteToWaitFor(`update subscriptions set category_id = '${categoryId}' where user_id = $1 and id = '${moved}'`, reader, () =>
                removeSubscriptions(db, reader, [science.subscriptions[0]!.id], science.newCategoryIds),
            );

            const left = await db
                .select({ id: subscriptions.id, categoryId: subscriptions.categoryId })
                .from(subscriptions)
                .where(eq(subscriptions.userId, reader));

            expect(left).toEqual([{ id: moved, categoryId: categoryId! }]);
        });
    });

    // A new reader and the catalogue's Science and Travel feeds; the reader is deleted again even when the test fails.
    async function withReaderAndCatalogue(run: (db: Database, reader: string, feedIds: string[]) => Promise<void>) {
        const db = drizzle({ client: pool, schema });
        const starters = await db.select({ feedId: starterFeeds.feedId }).from(starterFeeds).where(inArray(starterFeeds.categoryId, ['science', 'travel'])).orderBy(starterFeeds.categoryId);

        expect(starters.length).toBeGreaterThan(1);

        const reader = await newUser(db);

        try {
            await run(
                db,
                reader,
                starters.map((starter) => starter.feedId),
            );
        } finally {
            await db.delete(users).where(eq(users.id, reader));
        }
    }

    // A reader following one feed with one item, deleted again afterwards even when the test fails.
    async function withReaderAndItem(run: (db: Database, reader: string, itemId: string) => Promise<void>) {
        const db = drizzle({ client: pool, schema });
        const reader = await newUser(db);
        const feed = await newFeed(db);

        try {
            await db.insert(subscriptions).values({ slug: uniqueSlug(), userId: reader, feedId: feed });

            const [item] = await db
                .insert(items)
                .values({ feedId: feed, guid: 'race', title: 'Race', summary: '', contentHtml: '', hasFullContent: false, contentHash: 'race' })
                .returning({ id: items.id });

            await run(db, reader, item!.id);
        } finally {
            await db.delete(users).where(eq(users.id, reader));
            await db.delete(feeds).where(eq(feeds.id, feed));
        }
    }

    // A reader with one category and two feeds in Uncategorized, deleted again afterwards even when the test fails (the
    // user's delete takes the category and subscriptions with it).
    async function withReaderCategoryAndFeeds(run: (db: Database, reader: string, categoryId: string, subscriptionIds: string[]) => Promise<void>) {
        const db = drizzle({ client: pool, schema });
        const reader = await newUser(db);
        const feedIds = [await newFeed(db), await newFeed(db)];

        try {
            const categoryId = await newCategory(db, reader, 'Race');
            const followed = await db
                .insert(subscriptions)
                .values(feedIds.map((feedId) => ({ userId: reader, feedId, slug: uniqueSlug() })))
                .returning({ id: subscriptions.id });

            await run(
                db,
                reader,
                categoryId,
                followed.map((subscription) => subscription.id),
            );
        } finally {
            await db.delete(users).where(eq(users.id, reader));
            await db.delete(feeds).where(inArray(feeds.id, feedIds));
        }
    }

    // Another tab adds two categories under the library lock, and `write` starts between them. It must wait without holding
    // the second one, or Postgres ends one of the two as a deadlock.
    async function expectTurnsWith(db: Database, reader: string, [first, second]: [string, string], write: () => Promise<unknown>) {
        let pending: Promise<unknown> | undefined;

        await db.transaction(async (tx) => {
            await takeLibraryLock(tx, reader);
            await tx.insert(categories).values({ userId: reader, name: first, slug: uniqueSlug(), position: 0 });
            pending = write();
            expect(await isBlockedOnLock(pool, pending)).toBe(true);
            await tx.insert(categories).values({ userId: reader, name: second, slug: uniqueSlug(), position: 1 });
        });
        await pending;
    }

    // Runs `lockStatement` in an open transaction on its own connection, starts `write`, checks that it waits for that
    // transaction, then commits and lets the write finish.
    async function expectWriteToWaitFor(lockStatement: string, reader: string, write: () => Promise<unknown>) {
        const connection = await pool.connect();
        let pending: Promise<unknown> | undefined;

        try {
            await connection.query('begin');
            await connection.query(lockStatement, [reader]);
            pending = write();
            expect(await isBlockedOnLock(pool, pending)).toBe(true);
        } finally {
            await connection.query('commit');
            connection.release();
        }

        await pending;
    }
});

// True once Postgres reports a query waiting on a row lock; false if `pending` finishes first (it never waited).
async function isBlockedOnLock(pool: Pool, pending: Promise<unknown>): Promise<boolean> {
    let finished = false;

    // Both outcomes count as finished; the caller awaits `pending` itself, so a failure still fails the test.
    function markFinished() {
        finished = true;
    }

    pending.then(markFinished, markFinished);

    const deadline = Date.now() + LOCK_WAIT_TIMEOUT_MS;

    while (!finished && Date.now() < deadline) {
        const { rows } = await pool.query<{ waiting: number }>(WAITING_ON_LOCKS);

        if (rows[0]?.waiting)
            return true;

        await Bun.sleep(POLL_MS);
    }

    return false;
}

// True if these subscriptions can be locked without waiting (FOR UPDATE NOWAIT), so no other transaction holds any of
// them right now. The lock is given back at once.
async function canLockAtOnce(pool: Pool, subscriptionIds: string[]): Promise<boolean> {
    const connection = await pool.connect();

    try {
        await connection.query('begin');
        await connection.query('select id from subscriptions where id = any($1::uuid[]) for update nowait', [subscriptionIds]);

        return true;
    } catch (err) {
        // 55P03 (lock_not_available): another transaction holds one of them.
        if (hasCode(err, '55P03'))
            return false;

        throw err;
    } finally {
        await connection.query('rollback');
        connection.release();
    }
}
