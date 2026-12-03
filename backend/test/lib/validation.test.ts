// parseInput turns any failed schema check into a 400 naming the first bad field; requireId turns an id that can't exist
// into a 404. The schemas' own rules are tested in packages/shared/test/requests.test.ts.

import { describe, expect, test } from 'bun:test';
import { z } from 'zod';
import { parseInput, requireId } from '../../src/lib/validation';
import { httpErrorThrownBy } from '../helpers/errors';
import { SAMPLE_UUID } from '../helpers/factories';

const BODY = z.object({ name: z.string().trim().max(5), color: z.string().optional() }, { error: 'The request body must be a JSON object' });

const NESTED = z.object({ deleted: z.array(z.object({ category: z.object({ name: z.string() }) })) });

describe('parseInput', () => {
    test('returns the checked value: cleaned, with unknown fields dropped', () => {
        expect(parseInput(BODY, { name: '  ab  ', userId: 'someone-else' })).toEqual({ name: 'ab' });
    });

    test('drops a __proto__ field without touching any prototype', () => {
        const parsed = parseInput(BODY, JSON.parse('{ "name": "ab", "__proto__": { "polluted": true } }'));

        expect(Object.getPrototypeOf(parsed)).toBe(Object.prototype);
        expect(Object.hasOwn(parsed, '__proto__')).toBe(false);
        expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    });

    test.each([
        ['missing', {}],
        ['the wrong type', { name: 5 }],
        ['too long', { name: 'abcdef' }],
    ])('a field that is %s → 400 bad_request naming it', (_case, body) => {
        const err = httpErrorThrownBy(() => parseInput(BODY, body));

        expect(err).toMatchObject({ status: 400, code: 'bad_request' });
        expect(err.message).toStartWith('name: ');
    });

    test('names only the first bad field', () => {
        expect(httpErrorThrownBy(() => parseInput(BODY, { name: 5, color: 5 })).message).toStartWith('name: ');
    });

    test('names a nested field by its path', () => {
        const err = httpErrorThrownBy(() => parseInput(NESTED, { deleted: [{ category: { name: 1 } }] }));

        expect(err.message).toStartWith('deleted.0.category.name: ');
    });

    test.each([[[]], [null], ['x'], [undefined]])('a body of %p → the schema\'s own message, without a path', (body) => {
        expect(httpErrorThrownBy(() => parseInput(BODY, body))).toMatchObject({ status: 400, code: 'bad_request', message: 'The request body must be a JSON object' });
    });

    test('Zod\'s issue list never reaches the error', () => {
        const err = httpErrorThrownBy(() => parseInput(BODY, { name: 5 }));

        expect(err).not.toHaveProperty('issues');
        expect(err.cause).toBeUndefined();
    });
});

describe('requireId', () => {
    test('accepts a UUID in any case and lowercases it', () => {
        expect(requireId(SAMPLE_UUID.toUpperCase(), 'item_not_found', 'Item not found')).toBe(SAMPLE_UUID);
    });

    test('takes only a record\'s own 404 code: the generic not_found means an unknown route', () => {
        // @ts-expect-error a record's 404 needs its own code, e.g. item_not_found; the typecheck fails if this compiles.
        expect(requireId(SAMPLE_UUID, 'not_found', 'Item not found')).toBe(SAMPLE_UUID);
    });

    test.each(['banana', '', 'order', `${SAMPLE_UUID}a`])('%p → 404 with the given code and message, like an id that is not yours', (value) => {
        expect(httpErrorThrownBy(() => requireId(value, 'category_not_found', 'Category not found'))).toMatchObject({
            status: 404,
            code: 'category_not_found',
            message: 'Category not found',
        });
    });
});
