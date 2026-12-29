import { sql } from 'drizzle-orm';
import { boolean, check, customType, index, jsonb, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { createShortId } from '../../lib/short-id';
import { users } from '../auth/auth.schema';
import { feeds } from '../feeds/feeds.schema';

const tsvector = customType<{ data: string }>({
    dataType: () => 'tsvector',
});

/**
 * One row per article per feed, shared by every reader who follows the feed; (feed_id, guid) is the dedup key. `sort_at`
 * (published, else first seen) orders lists; `first_seen_at` is set once, so an edited article never looks new again.
 * `page_checked_at`: when the article's page was read for what the feed left out (a summary, image alt text; once per item).
 */
export const items = pgTable(
    'items',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        feedId: uuid('feed_id')
            .notNull()
            .references(() => feeds.id, { onDelete: 'cascade' }),
        guid: text('guid').notNull(),
        /** Its address part (/feed/the-verge/x7Kp2mQa): 8 random base58 characters, made by every insert, never changed. */
        shortId: text('short_id').notNull().$defaultFn(() => createShortId()),
        url: text('url'),
        title: text('title').notNull(),
        author: text('author'),
        summary: text('summary').notNull(),
        contentHtml: text('content_html').notNull(),
        hasFullContent: boolean('has_full_content').notNull(),
        // The feed sent nothing to read (lib/feed/nothing-to-read.ts): its row opens the article's site.
        isLinkOnly: boolean('is_link_only').notNull().default(false),
        // Its discussion on another site (RSS <comments>, Hacker News), or null.
        discussionUrl: text('discussion_url'),
        imageUrl: text('image_url'),
        publishedAt: timestamp('published_at', { withTimezone: true }),
        updatedAt: timestamp('updated_at', { withTimezone: true }),
        firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull().defaultNow(),
        sortAt: timestamp('sort_at', { withTimezone: true })
            .notNull()
            .generatedAlwaysAs(sql`coalesce(published_at, first_seen_at)`),
        contentHash: text('content_hash').notNull(),
        pageCheckedAt: timestamp('page_checked_at', { withTimezone: true }),
        /** A full article with an image that has no alt attribute, for the page pass to look up (set at ingest). */
        hasUndescribedImages: boolean('has_undescribed_images').notNull().default(false),
        /** The alt text the article's page gives those images, by picture key (`imageKey`); null until found. */
        imageAlts: jsonb('image_alts').$type<Record<string, string>>(),
        search: tsvector('search').generatedAlwaysAs(sql`setweight(to_tsvector('english', title), 'A') || setweight(to_tsvector('english', summary), 'B')`),
    },
    (t) => [
        unique('items_feed_id_guid_unique').on(t.feedId, t.guid),
        uniqueIndex('items_short_id_unique').on(t.shortId),
        check('items_short_id_check', sql`${t.shortId} ~ '^[1-9A-HJ-NP-Za-km-z]{8}$'`),
        // Each ends with a column that no order needs, so the Unread list and the counts are answered from the index alone:
        // the rows are wide (summary, search), and there are far more of them than any page shows.
        index('items_feed_id_sort_at_idx').on(t.feedId, t.sortAt.desc().nullsFirst(), t.id.desc().nullsFirst(), t.firstSeenAt),
        index('items_feed_id_first_seen_at_idx').on(t.feedId, t.firstSeenAt, t.id),
        index('items_search_idx').using('gin', t.search),
        // Only items with no summary or with undescribed images, and no page check yet (the 7-day window can't be in it:
        // now() isn't immutable), a small share of items, so the page pass's lookup stays small.
        index('items_blurb_due_idx')
            .on(t.firstSeenAt.desc())
            .where(sql`(${t.summary} = '' or ${t.hasUndescribedImages}) and ${t.pageCheckedAt} is null and ${t.url} is not null`),
    ],
);

/**
 * A reader's read or unread marks that differ from their subscription's read cutoff (exceptions only); "mark all as
 * read" deletes the rows it covers, so the table stays small.
 */
export const itemReadStates = pgTable(
    'item_read_states',
    {
        userId: text('user_id')
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        itemId: uuid('item_id')
            .notNull()
            .references(() => items.id, { onDelete: 'cascade' }),
        isRead: boolean('is_read').notNull(),
    },
    (t) => [primaryKey({ columns: [t.userId, t.itemId] }), index('item_read_states_item_id_idx').on(t.itemId)],
);
