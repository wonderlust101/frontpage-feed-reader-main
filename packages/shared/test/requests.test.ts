// The request schemas: what each accepts, what it cleans (trims, lowercases) and what it refuses. The backend turns any
// refusal into a 400 (backend/test/lib/validation.test.ts), so these tests only check accepted or refused.

import { describe, expect, test } from 'bun:test';
import type { z } from 'zod';
import { MAX_PINS } from '../src/api';
import { pinPosition, pinsBody, uuid } from '../src/requests';

const SAMPLE_UUID = '0b6f7e7c-3a4d-4f1e-9b8a-2c5d6e7f8a9b';

const OTHER_UUID = '9b2d6c1e-4f3a-4e8b-a1c2-d3e4f5a6b7c8';

function isRefused(schema: z.ZodType, value: unknown): boolean {
    return !schema.safeParse(value).success;
}

describe('uuid', () => {
    test('accepts a UUID in lower or upper case and lowercases it', () => {
        expect(uuid.parse(SAMPLE_UUID)).toBe(SAMPLE_UUID);
        expect(uuid.parse(SAMPLE_UUID.toUpperCase())).toBe(SAMPLE_UUID);
    });

    test.each([
        ['an empty string', ''],
        ['one character short', SAMPLE_UUID.slice(1)],
        ['one character long', `${SAMPLE_UUID}a`],
        ['a missing hyphen', SAMPLE_UUID.replace('-', '0')],
        ['braces around it', `{${SAMPLE_UUID}}`],
        ['a non-hex character', SAMPLE_UUID.replace('b', 'g')],
        ['surrounding spaces', ` ${SAMPLE_UUID} `],
        ['a number', 42],
        ['null', null],
        ['a list', [SAMPLE_UUID]],
    ])('refuses %s', (_case, value) => {
        expect(isRefused(uuid, value)).toBe(true);
    });
});

describe('request bodies', () => {
    test.each([[[]], [null], ['x'], [undefined]])('a body of %p is refused with "The request body must be a JSON object"', (body) => {
        expect(pinsBody.safeParse(body).error?.issues[0]?.message).toBe('The request body must be a JSON object');
    });
});

describe('pinsBody', () => {
    test('keeps categories and feeds in the order sent, ids lowercased, unknown fields dropped', () => {
        const pins = [
            { type: 'feed', id: OTHER_UUID.toUpperCase() },
            { type: 'category', id: SAMPLE_UUID },
        ];

        expect(pinsBody.parse({ pins, userId: 'someone-else' })).toEqual({
            pins: [
                { type: 'feed', id: OTHER_UUID },
                { type: 'category', id: SAMPLE_UUID },
            ],
        });
    });

    test('the same id may appear once as a category and once as a feed', () => {
        const pins = [
            { type: 'category', id: SAMPLE_UUID },
            { type: 'feed', id: SAMPLE_UUID },
        ];

        expect(pinsBody.parse({ pins }).pins).toHaveLength(2);
    });

    test.each([
        ['no list', {}],
        ['not a list', { pins: 'all' }],
        ['an empty list', { pins: [] }],
        ['an unknown type', { pins: [{ type: 'item', id: SAMPLE_UUID }] }],
        ['a malformed id', { pins: [{ type: 'feed', id: 'banana' }] }],
        ['a missing entry', { pins: [null] }],
        ['the same pin twice', { pins: [{ type: 'feed', id: SAMPLE_UUID }, { type: 'feed', id: SAMPLE_UUID.toUpperCase() }] }],
    ])('refuses %s', (_case, body) => {
        expect(isRefused(pinsBody, body)).toBe(true);
    });

    test(`takes up to ${MAX_PINS} pins and refuses one more`, () => {
        const pins = Array.from({ length: MAX_PINS + 1 }, () => ({ type: 'category', id: crypto.randomUUID() }));

        expect(pinsBody.parse({ pins: pins.slice(0, MAX_PINS) }).pins).toHaveLength(MAX_PINS);
        expect(isRefused(pinsBody, { pins })).toBe(true);
    });
});

describe('pinPosition', () => {
    test('a missing or null position is null: an undo from before pins existed still restores', () => {
        expect(pinPosition.parse(undefined)).toBeNull();
        expect(pinPosition.parse(null)).toBeNull();
    });

    test('keeps a whole number of 0 or more', () => {
        expect(pinPosition.parse(0)).toBe(0);
        expect(pinPosition.parse(7)).toBe(7);
    });

    test.each([['a negative number', -1], ['a fraction', 1.5], ['text', '2'], ['past the integer range', 2 ** 31]])('refuses %s', (_case, value) => {
        expect(isRefused(pinPosition, value)).toBe(true);
    });
});
