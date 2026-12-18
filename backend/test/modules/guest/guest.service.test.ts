// The guest list against in-memory Postgres (PGlite): the 30-day window, scopes, the catalogue's titles and paging.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { sql } from 'drizzle-orm';
import { GUEST_WINDOW_DAYS } from '@frontpage/shared';
import { CATALOGUE } from '@frontpage/shared/catalogue';
import { applyCatalogueSync } from '../../../src/modules/guest/guest.catalogue';
import { listGuestItems } from '../../../src/modules/guest/guest.service';
import { parseGuestListQuery } from '../../../src/modules/guest/guest.validation';
import { httpErrorFrom, httpErrorThrownBy } from '../../helpers/errors';
import { catalogueOf, feedIdByUrl, newGuestItem } from '../../helpers/guest-seed';
import { SAMPLE_UUID } from '../../helpers/factories';
import { createTestDb } from '../../helpers/test-db';

// Two real catalogue slugs, so the category parameter validates.
const [TECH, NEWS] = [CATALOGUE[0]!.id, CATALOGUE[1]!.id];
const NOW = new Date('2026-03-10T12:00:00.000Z');
let testDb: Awaited<ReturnType<typeof createTestDb>>;
let techFeed: string;
let newsFeed: string;

beforeAll(async () => {
    testDb = await createTestDb();
    await applyCatalogueSync(testDb.db, catalogueOf([TECH, NEWS]));
    techFeed = await feedIdByUrl(testDb.db, `https://${TECH}0.test/rss`);
    newsFeed = await feedIdByUrl(testDb.db, `https://${NEWS}0.test/rss`);
    // The feed's own title differs from the catalogue's.
    await testDb.db.execute(sql`update feeds set title = 'Own title' where id = ${techFeed}`);
});

afterAll(async () => {
    await testDb.close();
});

const list = (query: unknown) => listGuestItems(testDb.db, parseGuestListQuery(query), NOW);

describe('listGuestItems', () => {
    test('lists catalogue items newest first, all unread', async () => {
        const older = await newGuestItem(testDb.db, techFeed, NOW, 3);
        const newer = await newGuestItem(testDb.db, newsFeed, NOW, 1);
        const page = await list({});

        expect(page.items.map((i) => i.id)).toEqual([newer, older]);
        expect(page.items.every((i) => !i.isRead)).toBe(true);
    });

    test('filters by category slug', async () => {
        const page = await list({ category: NEWS });

        expect(page.items.length).toBeGreaterThan(0);
        expect(new Set(page.items.map((i) => i.feed.categoryId))).toEqual(new Set([NEWS]));
    });

    test('filters by feed id', async () => {
        const page = await list({ feed: techFeed });

        expect(new Set(page.items.map((i) => i.feed.id))).toEqual(new Set([techFeed]));
        expect(page.hasPictures).toBe(false);
    });

    test('unknown category slug is 404 category_not_found', () => {
        const error = httpErrorThrownBy(() => parseGuestListQuery({ category: 'nope' }));

        expect([error.status, error.code]).toEqual([404, 'category_not_found']);
    });

    test('non-catalogue feed id is 404 feed_not_found', async () => {
        const error = await httpErrorFrom(list({ feed: SAMPLE_UUID }));

        expect([error.status, error.code]).toEqual([404, 'feed_not_found']);
    });

    test('both feed and category is 400', () => {
        const error = httpErrorThrownBy(() => parseGuestListQuery({ feed: SAMPLE_UUID, category: TECH }));

        expect(error.status).toBe(400);
    });

    test('leaves out items older than 30 days', async () => {
        const old = await newGuestItem(testDb.db, techFeed, NOW, GUEST_WINDOW_DAYS + 1);
        const page = await list({ limit: '100' });

        expect(page.items.map((i) => i.id)).not.toContain(old);
    });

    test('uses the catalogue title, not the feed\'s own', async () => {
        const page = await list({ feed: techFeed });

        expect(page.items[0]!.feed.title).toBe(`${TECH} 0`);
    });

    test('pages with a cursor without repeats', async () => {
        for (let n = 0; n < 5; n++)
            await newGuestItem(testDb.db, newsFeed, NOW, 10 + n);

        const seen: string[] = [];
        let cursor: string | undefined;
        let pages = 0;

        do {
            const page = await list({ limit: '2', ...(cursor && { cursor }) });

            seen.push(...page.items.map((i) => i.id));
            cursor = page.nextCursor ?? undefined;
            pages++;
        } while (cursor);

        expect(pages).toBeGreaterThanOrEqual(3);
        expect(new Set(seen).size).toBe(seen.length);
    });

    test('cursor past the window returns an empty last page', async () => {
        const all = await list({ limit: '100' });
        const oldest = all.items.at(-1)!;
        // A cursor at the window's edge: nothing older than 30 days is ever listed.
        const edge = await list({ limit: '1', order: 'oldest' });
        const farBack = await listGuestItems(
            testDb.db,
            { scope: { kind: 'all' }, order: 'newest', limit: 5, cursor: { order: 'newest', sortAt: oldest.sortAt.replace('Z', '000Z'), id: oldest.id } },
            NOW,
        );

        expect(edge.items).toHaveLength(1);
        expect(farBack.items).toEqual([]);
        expect(farBack.nextCursor).toBeNull();
    });
});
