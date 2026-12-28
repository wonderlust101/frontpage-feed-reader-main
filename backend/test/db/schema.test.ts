// The data model against an in-memory Postgres: every migration applies, and the constraints the app relies on hold.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { eq, sql } from 'drizzle-orm';
import { bookmarks, categories, feedIcons, feeds, imageThumbnails, itemReadStates, items, subscriptions, userPreferences, users } from '../../src/db/schema';
import { readPreferences } from '../../src/modules/preferences/preferences.service';
import { createTestDb } from '../helpers/test-db';
import { newFeed, newUser, uniqueSlug } from '../helpers/factories';

let testDb: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
    testDb = await createTestDb();
});

afterAll(async () => {
    await testDb.close();
});

// Inserts an item into a feed and returns the stored row.
async function newItem(feedId: string, overrides: Partial<typeof items.$inferInsert> = {}) {
    const [row] = await testDb.db
        .insert(items)
        .values({
            feedId,
            guid: crypto.randomUUID(),
            title: 'Rust compiler released',
            summary: 'Faster builds',
            contentHtml: '<p>Faster builds</p>',
            hasFullContent: false,
            contentHash: 'hash',
            ...overrides,
        })
        .returning();

    if (!row)
        throw new Error('Inserting the item returned no row');

    return row;
}

// The Postgres error code (e.g. 23505 unique violation) a failing query threw.
async function errorCode(query: Promise<unknown>): Promise<string | undefined> {
    try {
        await query;
    } catch (err) {
        const cause = (err as { cause?: { code?: string } }).cause;

        return cause?.code ?? (err as { code?: string }).code;
    }

    return undefined;
}

describe('items', () => {
    test('the same guid twice in one feed is rejected', async () => {
        const feedId = await newFeed(testDb.db);

        await newItem(feedId, { guid: 'same' });
        expect(await errorCode(newItem(feedId, { guid: 'same' }))).toBe('23505');
    });

    test('sort_at falls back to first_seen_at, and search matches title words', async () => {
        const feedId = await newFeed(testDb.db);
        const dated = await newItem(feedId, { publishedAt: new Date('2026-01-02T10:00:00.000Z') });
        const undated = await newItem(feedId);

        expect(dated.sortAt).toEqual(new Date('2026-01-02T10:00:00.000Z'));
        expect(undated.sortAt).toEqual(undated.firstSeenAt);

        const found = await testDb.db
            .select({ id: items.id })
            .from(items)
            .where(sql`${items.feedId} = ${feedId} and ${items.search} @@ websearch_to_tsquery('english', 'compilers')`);

        expect(found).toHaveLength(2);
    });
});

describe('foreign keys', () => {
    test('a bookmarked item and a followed feed cannot be deleted', async () => {
        const user = await newUser(testDb.db);
        const feedId = await newFeed(testDb.db);
        const item = await newItem(feedId);

        await testDb.db.insert(bookmarks).values({ userId: user, itemId: item.id });
        await testDb.db.insert(subscriptions).values({ slug: uniqueSlug(), userId: user, feedId });

        expect(await errorCode(testDb.db.delete(items).where(eq(items.id, item.id)))).toBe('23001');
        expect(await errorCode(testDb.db.delete(feeds).where(eq(feeds.id, feedId)))).toBe('23001');
    });

    test('deleting a user deletes all of their data, but not the shared feeds and items', async () => {
        const user = await newUser(testDb.db);
        const feedId = await newFeed(testDb.db);
        const item = await newItem(feedId);
        const [category] = await testDb.db.insert(categories).values({ slug: uniqueSlug(), userId: user, name: 'News', position: 0 }).returning();

        await testDb.db.insert(subscriptions).values({ slug: uniqueSlug(), userId: user, feedId, categoryId: category!.id });
        await testDb.db.insert(itemReadStates).values({ userId: user, itemId: item.id, isRead: true });
        await testDb.db.insert(bookmarks).values({ userId: user, itemId: item.id });
        await testDb.db.insert(userPreferences).values({ userId: user });

        await testDb.db.delete(users).where(eq(users.id, user));

        for (const table of [categories, subscriptions, itemReadStates, bookmarks, userPreferences])
            expect(await testDb.db.select().from(table).where(eq(table.userId, user))).toEqual([]);

        expect(await testDb.db.select().from(items).where(eq(items.id, item.id))).toHaveLength(1);
    });

    test('deleting a category moves its subscriptions to Uncategorized', async () => {
        const user = await newUser(testDb.db);
        const [category] = await testDb.db.insert(categories).values({ slug: uniqueSlug(), userId: user, name: 'News', position: 0 }).returning();
        const [subscription] = await testDb.db
            .insert(subscriptions)
            .values({ userId: user, feedId: await newFeed(testDb.db), slug: uniqueSlug(), categoryId: category!.id })
            .returning();

        await testDb.db.delete(categories).where(eq(categories.id, category!.id));

        const [after] = await testDb.db.select().from(subscriptions).where(eq(subscriptions.id, subscription!.id));

        expect(after!.categoryId).toBeNull();
    });
});

describe('updated_at', () => {
    test('moves forward when a row is updated through Drizzle', async () => {
        const [category] = await testDb.db
            .insert(categories)
            .values({ userId: await newUser(testDb.db), name: 'News', slug: uniqueSlug(), position: 0 })
            .returning();

        await Bun.sleep(5);

        const [renamed] = await testDb.db.update(categories).set({ name: 'World' }).where(eq(categories.id, category!.id)).returning();

        expect(renamed!.updatedAt.getTime()).toBeGreaterThan(category!.updatedAt.getTime());
    });
});

describe('checks and unique names', () => {
    test('category names are unique per user ignoring case', async () => {
        const user = await newUser(testDb.db);

        await testDb.db.insert(categories).values({ slug: uniqueSlug(), userId: user, name: 'News', position: 0 });
        expect(await errorCode(testDb.db.insert(categories).values({ slug: uniqueSlug(), userId: user, name: 'news', position: 1 }))).toBe('23505');
        await testDb.db.insert(categories).values({ slug: uniqueSlug(), userId: await newUser(testDb.db), name: 'news', position: 0 });
    });

    test('category names and feed titles refuse control characters, whatever writes them', async () => {
        const user = await newUser(testDb.db);
        const feedId = await newFeed(testDb.db);
        const [category] = await testDb.db.insert(categories).values({ slug: uniqueSlug(), userId: user, name: 'Dev 🧑‍💻', position: 0 }).returning();

        expect(await errorCode(testDb.db.insert(categories).values({ slug: uniqueSlug(), userId: user, name: 'a\u0007b', position: 1 }))).toBe('23514');
        expect(await errorCode(testDb.db.insert(categories).values({ slug: uniqueSlug(), userId: user, name: 'a\u0085b', position: 1 }))).toBe('23514');
        expect(await errorCode(testDb.db.update(categories).set({ name: 'Dev\u007F' }).where(eq(categories.id, category!.id)))).toBe('23514');
        expect(await errorCode(testDb.db.insert(subscriptions).values({ slug: uniqueSlug(), userId: user, feedId, customTitle: 'a\u001Fb' }))).toBe('23514');

        // No custom title (null) still means "the feed's own title".
        await testDb.db.insert(subscriptions).values({ slug: uniqueSlug(), userId: user, feedId, customTitle: null });
    });

    test('preferences reject an unsupported refresh interval or order', async () => {
        const user = await newUser(testDb.db);

        expect(await errorCode(testDb.db.insert(userPreferences).values({ userId: user, refreshIntervalMinutes: 45 }))).toBe('23514');
        expect(await errorCode(testDb.db.insert(userPreferences).values({ userId: user, itemOrder: 'random' as 'newest' }))).toBe('23514');

        const [defaults] = await testDb.db.insert(userPreferences).values({ userId: user }).returning();

        expect(defaults).toMatchObject({ layout: null, seen: [], refreshIntervalMinutes: 30, itemOrder: 'newest', showRead: true });
    });

    test('layout columns accept only list, media or cards, and the nullable ones accept null', async () => {
        const user = await newUser(testDb.db);
        const feedId = await newFeed(testDb.db);
        const grid = 'grid' as 'list';

        expect(await errorCode(testDb.db.insert(userPreferences).values({ userId: user, layout: grid }))).toBe('23514');
        expect(await errorCode(testDb.db.insert(userPreferences).values({ userId: user, uncategorizedLayout: grid }))).toBe('23514');
        expect(await errorCode(testDb.db.insert(categories).values({ slug: uniqueSlug(), userId: user, name: 'A', position: 0, layout: grid }))).toBe('23514');
        expect(await errorCode(testDb.db.insert(subscriptions).values({ slug: uniqueSlug(), userId: user, feedId, layout: grid }))).toBe('23514');

        await testDb.db.insert(userPreferences).values({ userId: user, uncategorizedLayout: null });
        await testDb.db.insert(categories).values({ slug: uniqueSlug(), userId: user, name: 'B', position: 0, layout: null });
        await testDb.db.insert(subscriptions).values({ slug: uniqueSlug(), userId: user, feedId, layout: null });

        // Every column takes all three layouts.
        for (const value of ['list', 'media', 'cards'] as const) {
            const reader = await newUser(testDb.db);

            await testDb.db.insert(userPreferences).values({ userId: reader, layout: value, uncategorizedLayout: value });
            await testDb.db.insert(categories).values({ slug: uniqueSlug(), userId: reader, name: 'C', position: 0, layout: value });
            await testDb.db.insert(subscriptions).values({ slug: uniqueSlug(), userId: reader, feedId, layout: value });
        }
    });
});

describe('images', () => {
    test('deleting a feed deletes its icon', async () => {
        const feedId = await newFeed(testDb.db);

        await testDb.db.insert(feedIcons).values({ feedId, image: Buffer.from([1, 2, 3]) });
        await testDb.db.delete(feeds).where(eq(feeds.id, feedId));

        expect(await testDb.db.select().from(feedIcons).where(eq(feedIcons.feedId, feedId))).toHaveLength(0);
    });

    test('a thumbnail round-trips its bytes as a Buffer', async () => {
        const sourceHash = crypto.randomUUID();

        await testDb.db.insert(imageThumbnails).values({ sourceHash, image: Buffer.from([0, 1, 255]), byteSize: 3 });

        const [row] = await testDb.db.select().from(imageThumbnails).where(eq(imageThumbnails.sourceHash, sourceHash));

        expect(Buffer.isBuffer(row!.image)).toBe(true);
        expect([...row!.image]).toEqual([0, 1, 255]);
    });
});

// Migration 0009: a stored title written twice over keeps one copy; other titles stay.
describe('migration 0009, doubled feed titles', () => {
    const migration = readFileSync(new URL('../../drizzle/0009_collapse_doubled_feed_titles.sql', import.meta.url), 'utf8');

    test('a doubled phrase keeps one copy; a doubled word and an ordinary title stay whole', async () => {
        const doubled = await newFeed(testDb.db, { title: 'Design MilkDesign Milk' });
        const word = await newFeed(testDb.db, { title: 'BonBon' });
        const plain = await newFeed(testDb.db, { title: 'CSS-Tricks' });

        await testDb.db.execute(sql.raw(migration));

        const titleOf = async (id: string) => (await testDb.db.select({ title: feeds.title }).from(feeds).where(eq(feeds.id, id)))[0]?.title;

        expect(await titleOf(doubled)).toBe('Design Milk');
        expect(await titleOf(word)).toBe('BonBon');
        expect(await titleOf(plain)).toBe('CSS-Tricks');
    });
});

// Migration 0016: every existing category, subscription and item gets its slug or short id, and the columns become
// required. Built from a database stopped at 0015, so the rows are inserted the way the old schema took them.
describe('migration 0016, slugs and short ids', () => {
    const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
    const SHORT_ID = /^[1-9A-HJ-NP-Za-km-z]{8}$/;
    let old: Awaited<ReturnType<typeof createTestDb>>;
    let reader: string;
    let other: string;

    beforeAll(async () => {
        old = await createTestDb({ upTo: '0015_link_only' });
        [reader, other] = [crypto.randomUUID(), crypto.randomUUID()];

        const names = ['Tech News', 'tech news!', 'Tech News 2', '🎮', 'Uncategorized', 'A'.repeat(90)];

        await old.db.execute(sql`insert into users (id, name, email) values (${reader}, 'R', ${`${reader}@example.com`}), (${other}, 'O', ${`${other}@example.com`})`);

        for (const [position, name] of names.entries())
            await old.db.execute(sql`insert into categories (user_id, name, position) values (${reader}, ${name}, ${position})`);

        await old.db.execute(sql`insert into categories (user_id, name, position) values (${other}, 'Tech News', 0)`);
        await old.db.execute(sql`
            with new_feeds as (
                insert into feeds (url, title) values ('https://a.example/1', 'The Verge'), ('https://a.example/2', 'The Verge!'), ('https://a.example/3', 'Bon Appétit')
                returning id, title
            ),
            followed as (
                insert into subscriptions (user_id, feed_id, custom_title)
                select ${reader}, id, case when title = 'Bon Appétit' then 'Food' end from new_feeds
                returning feed_id
            )
            insert into items (feed_id, guid, title, summary, content_html, has_full_content, content_hash)
            select feed_id, n::text || feed_id::text, 'T', 'S', '<p>S</p>', false, 'h' from followed, generate_series(1, 20) as n
        `);

        await old.applyRemaining();
    });

    afterAll(async () => {
        await old.close();
    });

    const slugsOf = async (table: 'categories' | 'subscriptions', userId: string) =>
        (await old.db.execute<{ slug: string }>(sql`select slug from ${sql.identifier(table)} where user_id = ${userId} order by slug`)).rows.map((row) => row.slug);

    test('categories get valid slugs, unique per reader, never "uncategorized"', async () => {
        const slugs = await slugsOf('categories', reader);

        expect(slugs).toHaveLength(6);
        expect(new Set(slugs).size).toBe(6);
        expect(slugs).toContain('tech-news');
        expect(slugs).toContain('tech-news-2');
        expect(slugs).toContain('category');
        expect(slugs).not.toContain('uncategorized');
        expect(slugs).toContain('uncategorized-2');

        for (const slug of slugs) {
            expect(slug).toMatch(SLUG);
            expect(slug.length).toBeLessThanOrEqual(64);
        }

        expect(await slugsOf('categories', other)).toEqual(['tech-news']);
    });

    test('subscriptions slug their custom title, else the feed title, unique per reader', async () => {
        const slugs = await slugsOf('subscriptions', reader);

        expect(slugs).toHaveLength(3);
        expect(new Set(slugs).size).toBe(3);
        expect(slugs).toContain('food');
        expect(slugs).toContain('the-verge');
        expect(slugs).toContain('the-verge-2');
    });

    test('every item gets its own short id', async () => {
        const { rows } = await old.db.execute<{ short_id: string }>(sql`select short_id from items`);

        expect(rows).toHaveLength(60);
        expect(new Set(rows.map((row) => row.short_id)).size).toBe(60);

        for (const row of rows)
            expect(row.short_id).toMatch(SHORT_ID);
    });

    test('the three columns are required now', async () => {
        const { rows } = await old.db.execute<{ is_nullable: string }>(sql`
            select is_nullable from information_schema.columns
            where (table_name, column_name) in (('categories', 'slug'), ('subscriptions', 'slug'), ('items', 'short_id'))
        `);

        expect(rows.map((row) => row.is_nullable)).toEqual(['NO', 'NO', 'NO']);
    });
});

// Migration 0017: accounts from before the release have seen every hint but the Discover tip, and their list stays a list.
describe('migration 0017, what a reader has seen', () => {
    const SEEN = ['welcome', 'tour-front-page', 'tour-article', 'tour-subscriptions', 'tip-category', 'tip-feed', 'tip-add-feed'];
    const [without, picked] = [crypto.randomUUID(), crypto.randomUUID()];
    let old: Awaited<ReturnType<typeof createTestDb>>;

    beforeAll(async () => {
        old = await createTestDb({ upTo: '0016_short_urls' });

        for (const id of [without, picked])
            await old.db.execute(sql`insert into users (id, name, email) values (${id}, 'R', ${`${id}@example.com`})`);

        await old.db.execute(sql`insert into user_preferences (user_id, layout, show_read) values (${picked}, 'cards', false)`);
        await old.applyRemaining();
    });

    afterAll(async () => {
        await old.close();
    });

    const rowOf = async (userId: string) => (await old.db.select().from(userPreferences).where(eq(userPreferences.userId, userId)))[0];

    test('a reader without a row gets one, with the list and seven hints seen', async () => {
        expect(await rowOf(without)).toMatchObject({ layout: 'list', seen: SEEN });
    });

    test('a reader with a row keeps its values', async () => {
        expect(await rowOf(picked)).toMatchObject({ layout: 'cards', showRead: false, seen: SEEN });
    });

    test('someone who signs up afterwards has seen nothing and picked nothing', async () => {
        const later = await newUser(old.db);

        expect(await readPreferences(old.db, later)).toEqual({ layout: 'list', uncategorizedLayout: null, isLayoutPicked: false, seen: [] });
    });
});
