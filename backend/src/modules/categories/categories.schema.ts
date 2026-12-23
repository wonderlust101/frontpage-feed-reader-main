import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import type { CategoryColor, PageLayout } from '@frontpage/shared';
import { users } from '../auth/auth.schema';

/**
 * A reader's folders for feeds (e.g. Frontend, Design), in sidebar `position` order; names are unique per reader
 * ignoring case. "Uncategorized" is not a row: it's a subscription whose category_id is null.
 */
export const categories = pgTable(
    'categories',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        userId: text('user_id')
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        name: text('name').notNull(),
        /** Its address part (/category/tech-news), from the name; follows renames, unique per reader. */
        slug: text('slug').notNull(),
        position: integer('position').notNull(),
        /** A brand field id; null = No color. */
        color: text('color').$type<CategoryColor>(),
        /** Overrides All items' layout for this category and its feeds; null = same as All items. */
        layout: text('layout').$type<PageLayout>(),
        /** Its place in the sidebar's Pinned list, shared with pinned subscriptions; null when not pinned. */
        pinPosition: integer('pin_position'),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        updatedAt: timestamp('updated_at', { withTimezone: true })
            .notNull()
            .defaultNow()
            .$onUpdate(() => new Date()),
    },
    (t) => [
        uniqueIndex('categories_user_id_name_unique').on(t.userId, sql`lower(${t.name})`),
        uniqueIndex('categories_user_id_slug_unique').on(t.userId, t.slug),
        index('categories_user_id_position_idx').on(t.userId, t.position),
        check('categories_slug_check', sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(${t.slug}) <= 64`),
        check('categories_layout_check', sql`${t.layout} in ('list', 'media', 'cards')`),
        check('categories_pin_position_check', sql`${t.pinPosition} >= 0`),
        // No control characters (U+0001–001F, U+007F–009F; Postgres can't store NUL), whatever writes the row.
        check('categories_name_no_control_characters', sql`${t.name} !~ '[\\x01-\\x1f\\x7f-\\x9f]'`),
    ],
);
