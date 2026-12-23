import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import type { PageLayout } from '@frontpage/shared';
import { users } from '../auth/auth.schema';
import { categories } from '../categories/categories.schema';
import { feeds } from '../feeds/feeds.schema';

/**
 * One row per feed a reader follows, holding everything personal about it: their title, category (null =
 * Uncategorized), pin and `read_cutoff` (items first seen before it count as read unless marked otherwise).
 */
export const subscriptions = pgTable(
    'subscriptions',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        userId: text('user_id')
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        feedId: uuid('feed_id')
            .notNull()
            .references(() => feeds.id, { onDelete: 'restrict' }),
        categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
        customTitle: text('custom_title'),
        /** Its address part (/feed/the-verge), from its title as the reader sees it; never follows the feed's own title. */
        slug: text('slug').notNull(),
        /** Overrides its parent's layout; null = same as its category (or Uncategorized). */
        layout: text('layout').$type<PageLayout>(),
        readCutoff: timestamp('read_cutoff', { withTimezone: true }),
        /** Its place in the sidebar's Pinned list, shared with pinned categories; null when not pinned. */
        pinPosition: integer('pin_position'),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        updatedAt: timestamp('updated_at', { withTimezone: true })
            .notNull()
            .defaultNow()
            .$onUpdate(() => new Date()),
    },
    (t) => [
        unique('subscriptions_user_id_feed_id_unique').on(t.userId, t.feedId),
        uniqueIndex('subscriptions_user_id_slug_unique').on(t.userId, t.slug),
        check('subscriptions_slug_check', sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(${t.slug}) <= 64`),
        index('subscriptions_category_id_idx').on(t.categoryId),
        index('subscriptions_feed_id_idx').on(t.feedId),
        check('subscriptions_layout_check', sql`${t.layout} in ('list', 'media', 'cards')`),
        check('subscriptions_pin_position_check', sql`${t.pinPosition} >= 0`),
        // No control characters (U+0001–001F, U+007F–009F; Postgres can't store NUL), whatever writes the row.
        check('subscriptions_custom_title_no_control_characters', sql`${t.customTitle} !~ '[\\x01-\\x1f\\x7f-\\x9f]'`),
    ],
);
