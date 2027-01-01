// Deleting an unused feed while somebody takes it, which needs real Postgres (PGlite has one connection): whoever comes first
// keeps the feed, with every article. Local Docker db only, never Neon; only the test's own feeds are deleted:
//   LIVE_FEEDS=1 RACE_TEST_DATABASE_URL=postgres://frontpage:frontpage@localhost:5432/frontpage bun run test:live

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { eq, inArray } from 'drizzle-orm';
import { createDatabase, type Database, type Transaction } from '../../src/db';
import { bookmarks, feeds, items, starterFeeds, subscriptions, users } from '../../src/db/schema';
import { describeError } from '../../src/lib/error-code';
import { deleteIfUnused } from '../../src/modules/feeds/feeds.cleanup';
import { newFeed, newUser, uniqueSlug } from '../helpers/factories';

const DATABASE_URL = process.env.RACE_TEST_DATABASE_URL ?? '';
const ARTICLES = 20;
const MONTH_AND_A_BIT_MS = 31 * 24 * 60 * 60 * 1000;

interface Scene { userId: string; feedId: string; itemId: string }

const TAKES: [string, (tx: Transaction, scene: Scene) => Promise<unknown>][] = [
    ['follows it', (tx, { userId, feedId }) => tx.insert(subscriptions).values({ userId, feedId, slug: uniqueSlug() })],
    ['puts it in the catalogue', (tx, { feedId }) => tx.insert(starterFeeds).values({ feedId, categoryId: 'design', title: 'Race', position: 0 })],
    ['bookmarks an article of it', (tx, { userId, itemId }) => tx.insert(bookmarks).values({ userId, itemId })],
];

describe.skipIf(!process.env.LIVE_FEEDS)('live: an unused feed that somebody takes as it is deleted', () => {
    let database: { db: Database; close: () => Promise<void> };
    const made: Scene[] = [];

    beforeAll(() => {
        if (!DATABASE_URL)
            return;

        if (!['localhost', '127.0.0.1'].includes(new URL(DATABASE_URL).hostname))
            throw new Error('RACE_TEST_DATABASE_URL must point at the local Docker Postgres (localhost), never Neon');

        database = createDatabase(DATABASE_URL);
    });

    afterAll(async () => {
        if (!database)
            return;

        // Accounts first: their bookmarks and subscriptions hold the feeds.
        await database.db.delete(users).where(inArray(users.id, made.map(({ userId }) => userId)));
        await database.db.delete(feeds).where(inArray(feeds.id, made.map(({ feedId }) => feedId)));
        await database.close();
    });

    async function unusedFeed(): Promise<Scene> {
        const userId = await newUser(database.db);
        const feedId = await newFeed(database.db, { updatedAt: new Date(Date.now() - MONTH_AND_A_BIT_MS) });
        const rows = await database.db
            .insert(items)
            .values(Array.from({ length: ARTICLES }, (_, i) => ({ feedId, guid: `${i}`, title: 'A', summary: '', contentHtml: '', hasFullContent: false, contentHash: 'h' })))
            .returning({ id: items.id });
        const scene = { userId, feedId, itemId: rows[0]!.id };

        made.push(scene);

        return scene;
    }

    const articlesOf = ({ feedId }: Scene) => database.db.$count(items, eq(items.feedId, feedId));

    test.skipIf(!DATABASE_URL).each(TAKES)('somebody %s just before: it stays whole', async (_name, take) => {
        const scene = await unusedFeed();
        const { promise: taken, resolve: hasTaken } = Promise.withResolvers<void>();
        const { promise: mayCommit, resolve: commit } = Promise.withResolvers<void>();
        const taking = database.db.transaction(async (tx) => {
            await take(tx, scene);
            hasTaken();
            await mayCommit;
        });

        await taken;

        // Not seen by the clean-up yet: it has to wait for it.
        const deleting = deleteIfUnused(database.db, scene.feedId).catch(describeError);

        await Bun.sleep(100);
        commit();
        await taking;

        expect(await deleting).not.toBe(true);
        expect(await articlesOf(scene)).toBe(ARTICLES);
    });

    test.skipIf(!DATABASE_URL).each(TAKES)('somebody %s just after: refused, and nothing is left behind', async (_name, take) => {
        const scene = await unusedFeed();

        expect(await deleteIfUnused(database.db, scene.feedId)).toBe(true);
        expect(await database.db.transaction((tx) => take(tx, scene)).catch(describeError)).toContain('PostgresError [23503]');
        expect(await articlesOf(scene)).toBe(0);
    });
});
