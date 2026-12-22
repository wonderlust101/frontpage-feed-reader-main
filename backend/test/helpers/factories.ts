import { sql } from 'drizzle-orm';
import { categories, feeds, users } from '../../src/db/schema';
import type { Database } from '../../src/db';

/**
 * A valid slug no other test row has, for categories and subscriptions inserted straight into the table.
 *
 * @returns "s-" and a random UUID.
 */
export function uniqueSlug(): string {
    return `s-${crypto.randomUUID()}`;
}

/** A well-formed id that no row has. */
export const SAMPLE_UUID = '0b6f7e7c-3a4d-4f1e-9b8a-2c5d6e7f8a9b';

/**
 * Inserts a reader.
 *
 * @param db - The test's database.
 * @returns Their id.
 */
export async function newUser(db: Database): Promise<string> {
    const id = crypto.randomUUID();

    await db.insert(users).values({ id, name: 'Reader', email: `${id}@example.com` });

    return id;
}

/**
 * Inserts one of the reader's categories.
 *
 * @param db - The test's database.
 * @param userId - The reader.
 * @param name - Its name.
 * @param position - Its place in the list.
 * @returns Its id.
 * @throws {Error} When the insert returns no row.
 */
export async function newCategory(db: Database, userId: string, name = 'Design', position = 0): Promise<string> {
    const [row] = await db.insert(categories).values({ userId, name, slug: uniqueSlug(), position }).returning({ id: categories.id });

    if (!row)
        throw new Error('Inserting the category returned no row');

    return row.id;
}

/**
 * Inserts a feed at a fresh URL.
 *
 * @param db - The test's database.
 * @param values - Columns to override.
 * @returns The feed's id.
 * @throws {Error} When the insert returns no row.
 */
export async function newFeed(db: Database, values: Partial<typeof feeds.$inferInsert> = {}): Promise<string> {
    const [row] = await db
        .insert(feeds)
        .values({ url: `https://feeds.example/${crypto.randomUUID()}.xml`, title: 'Example', ...values })
        .returning({ id: feeds.id });

    if (!row)
        throw new Error('Inserting the feed returned no row');

    return row.id;
}

/**
 * Inserts `count` new feeds the reader follows, in one statement, for tests that need a reader at a limit.
 *
 * @param db - The test's database.
 * @param userId - The reader.
 * @param count - How many feeds.
 */
export async function followManyFeeds(db: Database, userId: string, count: number): Promise<void> {
    await db.execute(sql`
        with new_feeds as (
            insert into feeds (url, title)
            select 'https://many.example/' || ${userId} || '/' || n || '.xml', 'Feed ' || n from generate_series(1, ${count}::integer) as n
            returning id
        )
        insert into subscriptions (user_id, feed_id, slug) select ${userId}, id, 'feed-' || id from new_feeds
    `);
}
