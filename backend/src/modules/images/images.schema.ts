import { customType, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { feeds } from '../feeds/feeds.schema';

// PGlite returns a Uint8Array and node-postgres a Buffer; always hand out a Buffer so Express does not JSON-encode bytes.
const bytea = customType<{ data: Buffer; driverData: Uint8Array }>({
    dataType: () => 'bytea',
    fromDriver: (value) => Buffer.from(value),
});

/** One stored icon per feed: the 96×96 WebP the icon pass made (feeds.icon_hash fingerprints it). */
export const feedIcons = pgTable('feed_icons', {
    feedId: uuid('feed_id')
        .primaryKey()
        .references(() => feeds.id, { onDelete: 'cascade' }),
    image: bytea('image').notNull(),
});

/** Article thumbnails made on first request, a cache capped by total size; the least recently viewed go first. */
export const imageThumbnails = pgTable(
    'image_thumbnails',
    {
        /** sha256 hex of the source URL. */
        sourceHash: text('source_hash').primaryKey(),
        image: bytea('image').notNull(),
        byteSize: integer('byte_size').notNull(),
        lastViewedAt: timestamp('last_viewed_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [index('image_thumbnails_last_viewed_at_idx').on(t.lastViewedAt)],
);

/**
 * How large the reader's copy of an article picture is, so the text keeps its place while the picture loads. Learned the
 * first time a reader opens it; feeds that give a size themselves need none.
 *
 * shortcut: a row (about 130 bytes) for each picture ever opened, never deleted; delete the oldest if it nears 100 MB.
 */
export const imageSizes = pgTable('image_sizes', {
    /** sha256 hex of the source URL. */
    sourceHash: text('source_hash').primaryKey(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
});
