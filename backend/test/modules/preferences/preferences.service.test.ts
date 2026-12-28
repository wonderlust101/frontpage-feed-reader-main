// The preferences service against an in-memory Postgres (PGlite): a reader without a row gets the defaults, an update
// changes only the fields sent, and readers never see each other's values.

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { sql } from 'drizzle-orm';
import type { PageLayout, Preferences } from '@frontpage/shared';
import { readPreferences, updatePreferences } from '../../../src/modules/preferences/preferences.service';
import { createTestDb } from '../../helpers/test-db';
import { newUser } from '../../helpers/factories';

const UNSAVED: Preferences = { layout: 'list', uncategorizedLayout: null, isLayoutPicked: false, seen: [] };

let testDb: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
    testDb = await createTestDb();
});

afterAll(async () => {
    await testDb.close();
});

beforeEach(async () => {
    await testDb.db.execute(sql`truncate table users cascade`);
});

// The answer once `layout` was picked and no hint has been seen.
function saved(layouts: { layout: PageLayout; uncategorizedLayout: PageLayout | null }): Preferences {
    return { ...layouts, isLayoutPicked: true, seen: [] };
}

describe('readPreferences', () => {
    test('a reader without a row gets the column defaults', async () => {
        const userId = await newUser(testDb.db);

        expect(await readPreferences(testDb.db, userId)).toEqual(UNSAVED);
    });
});

describe('updatePreferences', () => {
    test('the first update creates the row', async () => {
        const userId = await newUser(testDb.db);

        expect(await updatePreferences(testDb.db, userId, { layout: 'cards' })).toEqual(saved({ layout: 'cards', uncategorizedLayout: null }));
        expect(await readPreferences(testDb.db, userId)).toEqual(saved({ layout: 'cards', uncategorizedLayout: null }));
    });

    test('a later update keeps the field it does not send', async () => {
        const userId = await newUser(testDb.db);

        await updatePreferences(testDb.db, userId, { layout: 'cards' });

        expect(await updatePreferences(testDb.db, userId, { uncategorizedLayout: 'media' })).toEqual({
            layout: 'cards',
            uncategorizedLayout: 'media',
            isLayoutPicked: true,
            seen: [],
        });
    });

    test('two saves at once keep both hints', async () => {
        const userId = await newUser(testDb.db);

        await Promise.all([updatePreferences(testDb.db, userId, { seen: ['welcome'] }), updatePreferences(testDb.db, userId, { seen: ['tip-feed'] })]);

        expect((await readPreferences(testDb.db, userId)).seen.sort()).toEqual(['tip-feed', 'welcome']);
    });

    test('a hint sent again is stored once, and earlier ones stay', async () => {
        const userId = await newUser(testDb.db);

        await updatePreferences(testDb.db, userId, { seen: ['welcome', 'tip-feed'] });

        expect((await updatePreferences(testDb.db, userId, { seen: ['welcome', 'tip-category'] })).seen).toEqual(['welcome', 'tip-feed', 'tip-category']);
    });

    test('saving a hint does not pick a layout, and saving a layout keeps the hints', async () => {
        const userId = await newUser(testDb.db);

        expect(await updatePreferences(testDb.db, userId, { seen: ['welcome'] })).toEqual({ ...UNSAVED, seen: ['welcome'] });
        expect(await updatePreferences(testDb.db, userId, { layout: 'list' })).toEqual({ ...saved({ layout: 'list', uncategorizedLayout: null }), seen: ['welcome'] });
    });

    test('null clears the Uncategorized layout', async () => {
        const userId = await newUser(testDb.db);

        await updatePreferences(testDb.db, userId, { uncategorizedLayout: 'media' });

        expect(await updatePreferences(testDb.db, userId, { uncategorizedLayout: null })).toEqual(UNSAVED);
    });

    test('readers never see each other\'s values', async () => {
        const [first, second] = [await newUser(testDb.db), await newUser(testDb.db)];

        await updatePreferences(testDb.db, first, { layout: 'media', uncategorizedLayout: 'cards' });

        expect(await readPreferences(testDb.db, second)).toEqual(UNSAVED);
        expect(await readPreferences(testDb.db, first)).toEqual(saved({ layout: 'media', uncategorizedLayout: 'cards' }));
    });
});
