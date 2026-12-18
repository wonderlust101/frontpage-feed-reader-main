import { sql } from 'drizzle-orm';
import { boolean, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import type { FeedErrorCode, FeedFormat } from '@frontpage/shared';

/**
 * One row per feed URL, shared by every reader who follows it (their own titles and read state live on subscriptions):
 * what the feed says about itself, how its last fetches went, and when to fetch it next.
 */
export const feeds = pgTable(
    'feeds',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        url: text('url').notNull().unique(),

        title: text('title').notNull(),
        description: text('description'),
        siteUrl: text('site_url'),
        imageUrl: text('image_url'),
        /** Fingerprint of the stored icon (feed_icons); null while the feed has none. */
        iconHash: text('icon_hash'),
        /** When the icon pass last looked for an icon, found or not. */
        iconCheckedAt: timestamp('icon_checked_at', { withTimezone: true }),
        /**
         * Site-wide texts this site's article pages give (taglines, a paragraph every page opens with), newline-joined,
         * found by the page summary pass; never used as a summary.
         */
        pageTagline: text('page_tagline'),
        /** Fingerprints of blocks the feed repeats in most articles (a membership plea), dropped from bodies when they are read. */
        repeatedBlocks: text('repeated_blocks')
            .array()
            .notNull()
            .default(sql`'{}'::text[]`),
        format: text('format').$type<FeedFormat>(),
        language: text('language'),

        etag: text('etag'),
        lastModified: text('last_modified'),

        lastFetchedAt: timestamp('last_fetched_at', { withTimezone: true }),
        lastSuccessAt: timestamp('last_success_at', { withTimezone: true }),
        lastErrorCode: text('last_error_code').$type<FeedErrorCode>(),
        lastErrorMessage: text('last_error_message'),
        lastErrorStatus: integer('last_error_status'),
        /** Whether the last failure is likely temporary (HttpError.retryable); meaningful only while last_error_code is set. */
        lastErrorRetryable: boolean('last_error_retryable').notNull().default(false),
        consecutiveFailures: integer('consecutive_failures').notNull().default(0),
        latestItemAt: timestamp('latest_item_at', { withTimezone: true }),

        nextFetchAt: timestamp('next_fetch_at', { withTimezone: true }).notNull().defaultNow(),

        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        updatedAt: timestamp('updated_at', { withTimezone: true })
            .notNull()
            .defaultNow()
            .$onUpdate(() => new Date()),
    },
    (t) => [index('feeds_next_fetch_at_idx').on(t.nextFetchAt)],
);

/** The curated catalog (packages/shared/data/frontpage-sample-feeds.json): feeds shown to guests and offered to new readers as starter packs. */
export const starterFeeds = pgTable('starter_feeds', {
    feedId: uuid('feed_id')
        .primaryKey()
        .references(() => feeds.id, { onDelete: 'cascade' }),
    categoryId: text('category_id').notNull(),
    title: text('title').notNull(),
    position: integer('position').notNull(),
});
