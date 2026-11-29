// isConstraintViolation, checked against real errors from PGlite, wrapped by Drizzle as in production.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { categories, subscriptions } from '../../src/db/schema';
import { isConstraintViolation } from '../../src/lib/error-code';
import { createTestDb } from '../helpers/test-db';
import { SAMPLE_UUID, newCategory, newFeed, newUser } from '../helpers/factories';

let testDb: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
    testDb = await createTestDb();
});

afterAll(async () => {
    await testDb.close();
});

// Awaits a query that must fail and returns what it threw.
async function thrownBy(query: Promise<unknown>): Promise<unknown> {
    return query.then(
        () => {
            throw new Error('expected the query to fail');
        },
        (err: unknown) => err,
    );
}

describe('isConstraintViolation', () => {
    test('a foreign key error from Postgres, wrapped by Drizzle, names the foreign key', async () => {
        const userId = await newUser(testDb.db);
        const feedId = await newFeed(testDb.db);
        const err = await thrownBy(testDb.db.insert(subscriptions).values({ userId, feedId, categoryId: SAMPLE_UUID }));

        expect(isConstraintViolation(err, 'subscriptions_category_id_categories_id_fk')).toBe(true);
        expect(isConstraintViolation(err, 'categories_user_id_name_unique')).toBe(false);
    });

    test('a unique index error names the index', async () => {
        const userId = await newUser(testDb.db);

        await newCategory(testDb.db, userId, 'Design');

        const err = await thrownBy(testDb.db.insert(categories).values({ userId, name: 'DESIGN', position: 1 }));

        expect(isConstraintViolation(err, 'categories_user_id_name_unique')).toBe(true);
    });

    test('an unwrapped driver error is matched too', () => {
        expect(isConstraintViolation({ constraint: 'some_fk' }, 'some_fk')).toBe(true);
    });

    test('errors without a constraint are not matched', () => {
        expect(isConstraintViolation(new Error('boom'), 'some_fk')).toBe(false);
        expect(isConstraintViolation(new Error('wrapped', { cause: 'text' }), 'some_fk')).toBe(false);
        expect(isConstraintViolation(null, 'some_fk')).toBe(false);
    });
});
