// The preferences service against an in-memory Postgres (PGlite): a reader without a row gets the defaults, an update
// changes only the fields sent, and readers never see each other's values.

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { sql } from 'drizzle-orm';
import { readPreferences, updatePreferences } from '../../../src/modules/preferences/preferences.service';
import { createTestDb } from '../../helpers/test-db';
import { newUser } from '../../helpers/factories';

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

describe('readPreferences', () => {
    test('a reader without a row gets the column defaults', async () => {
        const userId = await newUser(testDb.db);

        expect(await readPreferences(testDb.db, userId)).toEqual({ layout: 'list', uncategorizedLayout: null });
    });
});

describe('updatePreferences', () => {
    test('the first update creates the row', async () => {
        const userId = await newUser(testDb.db);

        expect(await updatePreferences(testDb.db, userId, { layout: 'cards' })).toEqual({ layout: 'cards', uncategorizedLayout: null });
        expect(await readPreferences(testDb.db, userId)).toEqual({ layout: 'cards', uncategorizedLayout: null });
    });

    test('a later update keeps the field it does not send', async () => {
        const userId = await newUser(testDb.db);

        await updatePreferences(testDb.db, userId, { layout: 'cards' });

        expect(await updatePreferences(testDb.db, userId, { uncategorizedLayout: 'media' })).toEqual({
            layout: 'cards',
            uncategorizedLayout: 'media',
        });
    });

    test('null clears the Uncategorized layout', async () => {
        const userId = await newUser(testDb.db);

        await updatePreferences(testDb.db, userId, { uncategorizedLayout: 'media' });

        expect(await updatePreferences(testDb.db, userId, { uncategorizedLayout: null })).toEqual({ layout: 'list', uncategorizedLayout: null });
    });

    test('readers never see each other\'s values', async () => {
        const [first, second] = [await newUser(testDb.db), await newUser(testDb.db)];

        await updatePreferences(testDb.db, first, { layout: 'media', uncategorizedLayout: 'cards' });

        expect(await readPreferences(testDb.db, second)).toEqual({ layout: 'list', uncategorizedLayout: null });
        expect(await readPreferences(testDb.db, first)).toEqual({ layout: 'media', uncategorizedLayout: 'cards' });
    });
});
