// isConstraintViolation, retryOnClash and describeError, checked against real errors from PGlite, wrapped by Drizzle as in production.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { categories, subscriptions, users } from '../../src/db/schema';
import { describeError, isConstraintViolation, retryOnClash } from '../../src/lib/error-code';
import { createTestDb } from '../helpers/test-db';
import { SAMPLE_UUID, newCategory, newFeed, newUser, uniqueSlug } from '../helpers/factories';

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
        const err = await thrownBy(testDb.db.insert(subscriptions).values({ slug: uniqueSlug(), userId, feedId, categoryId: SAMPLE_UUID }));

        expect(isConstraintViolation(err, 'subscriptions_category_id_categories_id_fk')).toBe(true);
        expect(isConstraintViolation(err, 'categories_user_id_name_unique')).toBe(false);
    });

    test('a unique index error names the index', async () => {
        const userId = await newUser(testDb.db);

        await newCategory(testDb.db, userId, 'Design');

        const err = await thrownBy(testDb.db.insert(categories).values({ slug: uniqueSlug(), userId, name: 'DESIGN', position: 1 }));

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

describe('describeError', () => {
    test('a duplicate-key error hides the SQL, the values and the Postgres detail', async () => {
        const reader = { name: 'Reader', email: 'secret@example.com' };

        await testDb.db.insert(users).values({ id: crypto.randomUUID(), ...reader });

        const description = describeError(await thrownBy(testDb.db.insert(users).values({ id: crypto.randomUUID(), ...reader })));

        expect(description).not.toContain('secret@example.com');
        expect(description).not.toContain('insert');
        expect(description).toContain('DrizzleQueryError (query and values hidden)');
        expect(description).toContain('caused by: PostgresError [23505] table=users constraint=users_email_unique');
    });

    test('a bad-input error hides the value Postgres quotes', async () => {
        const description = describeError(await thrownBy(testDb.db.select().from(categories).where(eq(categories.id, 'secret@example.com'))));

        expect(description).not.toContain('secret@example.com');
        expect(description).toContain('PostgresError [22P02]');
    });

    test('an Error gives its name, message, code and stack frames', () => {
        const description = describeError(Object.assign(new Error('connect refused'), { code: 'ECONNREFUSED' }));

        expect(description.startsWith('Error: connect refused [ECONNREFUSED]')).toBe(true);
        expect(description).toContain('\n    at ');
    });

    test('a cause loop ends', () => {
        const a = new Error('a');
        const b = new Error('b', { cause: a });

        a.cause = b;

        expect(describeError(a).split('caused by: ').length - 1).toBeLessThanOrEqual(4);
    });

    test('a value that cannot be described still gives a line, never a throw', () => {
        const brokenStack = Object.defineProperty(new Error('broken'), 'stack', {
            get() {
                throw new Error('no stack');
            },
        });
        const brokenCause = Object.defineProperty(new Error('outer'), 'cause', {
            get() {
                throw new Error('no cause');
            },
        });

        expect(describeError(Object.create(null))).toBe('(this error could not be described)');
        expect(describeError(brokenStack)).toBe('(this error could not be described)');
        expect(describeError(brokenCause)).toStartWith('Error: outer');
        expect(describeError(brokenCause)).toEndWith('caused by: (this error could not be described)');
    });

    test('a thrown string is shown as it is', () => {
        expect(describeError('oops')).toBe('oops');
    });
});

describe('retryOnClash', () => {
    // What Postgres throws for a unique index, as error-code.ts reads it.
    const clash = (constraint: string) => Object.assign(new Error('duplicate key'), { code: '23505', constraint });

    test('tries again after a clash on the named index, at most three times', async () => {
        let calls = 0;
        const write = () => (++calls < 3 ? Promise.reject(clash('x_slug_unique')) : Promise.resolve('done'));

        expect(await retryOnClash(write, 'x_slug_unique')).toBe('done');
        expect(calls).toBe(3);
    });

    test('takes several indexes, and counts clashes on any of them together', async () => {
        const clashes = ['x_slug_unique', 'x_name_unique'];
        const write = () => (clashes.length > 0 ? Promise.reject(clash(clashes.pop()!)) : Promise.resolve('done'));

        expect(await retryOnClash(write, 'x_slug_unique', 'x_name_unique')).toBe('done');
    });

    test('gives up after three clashes', async () => {
        let calls = 0;

        expect(
            retryOnClash(() => {
                calls++;

                return Promise.reject(clash('x_slug_unique'));
            }, 'x_slug_unique'),
        ).rejects.toThrow('duplicate key');
        await Bun.sleep(0);
        expect(calls).toBe(3);
    });

    test('any other error goes straight through', async () => {
        let calls = 0;

        expect(
            retryOnClash(() => {
                calls++;

                return Promise.reject(clash('x_name_unique'));
            }, 'x_slug_unique'),
        ).rejects.toThrow('duplicate key');
        await Bun.sleep(0);
        expect(calls).toBe(1);
    });
});
