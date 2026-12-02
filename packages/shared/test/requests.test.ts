// The request schemas: what each accepts, what it cleans (trims, lowercases) and what it refuses. The backend turns any
// refusal into a 400 (backend/test/lib/validation.test.ts), so these tests only check accepted or refused.

import { describe, expect, test } from 'bun:test';
import type { z } from 'zod';
import { MAX_CATEGORIES, MAX_CATEGORY_NAME_LENGTH, MAX_PINS, MAX_UNDO_ENTRIES } from '../src/api';
import { categoriesUndoBody, categoryIdsBody, createCategoryBody, pinPosition, pinsBody, updateCategoryBody, uuid, type CategoryUndo } from '../src/requests';

const SAMPLE_UUID = '0b6f7e7c-3a4d-4f1e-9b8a-2c5d6e7f8a9b';

const OTHER_UUID = '9b2d6c1e-4f3a-4e8b-a1c2-d3e4f5a6b7c8';

const UNDO: CategoryUndo = { category: { id: SAMPLE_UUID, name: 'Design', color: 'sky', position: 2, pinPosition: null }, feedIds: [] };

// Names and titles the readable-name rule refuses: control characters, or nothing visible.
const HIDDEN_CHARACTER_NAMES: [string, string][] = [['control characters only', '\u0007\u0007'], ['a NUL inside letters', 'a\u0000b'], ['zero-width spaces only', '\u200B']];

function isRefused(schema: z.ZodType, value: unknown): boolean {
    return !schema.safeParse(value).success;
}

// `count` distinct UUIDs.
function uuids(count: number): string[] {
    return Array.from({ length: count }, () => crypto.randomUUID());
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

describe('createCategoryBody', () => {
    test('trims the name and drops unknown fields', () => {
        expect(createCategoryBody.parse({ name: '  Design  ', userId: 'someone-else', position: 0 })).toEqual({ name: 'Design' });
    });

    test('keeps a brand color or null', () => {
        expect(createCategoryBody.parse({ name: 'A', color: 'lemon' })).toEqual({ name: 'A', color: 'lemon' });
        expect(createCategoryBody.parse({ name: 'A', color: null })).toEqual({ name: 'A', color: null });
    });

    test('accepts a name of exactly the maximum length, measured after trimming', () => {
        const name = 'x'.repeat(MAX_CATEGORY_NAME_LENGTH);

        expect(createCategoryBody.parse({ name: ` ${name} ` })).toEqual({ name });
    });

    test('accepts an emoji built with a zero-width joiner', () => {
        expect(createCategoryBody.parse({ name: 'Dev 🧑‍💻' })).toEqual({ name: 'Dev 🧑‍💻' });
    });

    test.each([undefined, '', '   ', 42, 'x'.repeat(MAX_CATEGORY_NAME_LENGTH + 1)])('refuses the name %p', (name) => {
        expect(isRefused(createCategoryBody, { name })).toBe(true);
    });

    test.each(HIDDEN_CHARACTER_NAMES)('refuses a name of %s', (_case, name) => {
        expect(isRefused(createCategoryBody, { name })).toBe(true);
    });

    // "none" is the frontend's id for No color; the API stores that as null.
    test.each(['none', 'red', 'LEMON', 3, {}])('refuses the color %p', (color) => {
        expect(isRefused(createCategoryBody, { name: 'A', color })).toBe(true);
    });
});

describe('updateCategoryBody', () => {
    test('takes a name, a color or both', () => {
        expect(updateCategoryBody.parse({ name: ' Dev ' })).toEqual({ name: 'Dev' });
        expect(updateCategoryBody.parse({ color: null })).toEqual({ color: null });
        expect(updateCategoryBody.parse({ name: 'Dev', color: 'rose' })).toEqual({ name: 'Dev', color: 'rose' });
    });

    test('refuses a body with nothing to change', () => {
        expect(updateCategoryBody.safeParse({ position: 3 }).error?.issues[0]?.message).toBe('Send name, color or both');
    });

    test.each<[string, unknown]>([['a blank name', { name: '' }], ['the "none" color', { color: 'none' }]])('refuses %s', (_case, body) => {
        expect(isRefused(updateCategoryBody, body)).toBe(true);
    });

    test.each(HIDDEN_CHARACTER_NAMES)('refuses a name of %s', (_case, name) => {
        expect(isRefused(updateCategoryBody, { name })).toBe(true);
    });
});

describe('categoryIdsBody (reorder and delete)', () => {
    test('keeps the order and lowercases the ids', () => {
        const [first, second] = uuids(2) as [string, string];

        expect(categoryIdsBody.parse({ ids: [second.toUpperCase(), first] })).toEqual({ ids: [second, first] });
    });

    test.each([
        ['not a list', SAMPLE_UUID],
        ['an empty list', []],
        ['more than MAX_CATEGORIES ids', uuids(MAX_CATEGORIES + 1)],
        ['a value that is not a UUID', [SAMPLE_UUID, 'design']],
        ['the same id twice, in different case', [SAMPLE_UUID, SAMPLE_UUID.toUpperCase()]],
    ])('refuses %s', (_case, ids) => {
        expect(isRefused(categoryIdsBody, { ids })).toBe(true);
    });
});

describe('categoriesUndoBody', () => {
    test('an undo from before pins existed (no pinPosition) restores the category unpinned', () => {
        const category = { ...UNDO.category, pinPosition: undefined };

        expect(categoriesUndoBody.parse({ deleted: [{ ...UNDO, category }] }).deleted[0]?.category.pinPosition).toBeNull();
    });

    test('keeps a pinned category\'s place, and refuses a position that is not a whole number of 0 or more', () => {
        const pinned = { ...UNDO, category: { ...UNDO.category, pinPosition: 3 } };

        expect(categoriesUndoBody.parse({ deleted: [pinned] }).deleted[0]?.category.pinPosition).toBe(3);
        expect(isRefused(categoriesUndoBody, { deleted: [{ ...UNDO, category: { ...UNDO.category, pinPosition: -1 } }] })).toBe(true);
    });

    test('passes a well-formed undo through, lowercasing ids', () => {
        const feedId = crypto.randomUUID();

        expect(categoriesUndoBody.parse({ deleted: [{ ...UNDO, feedIds: [feedId.toUpperCase()] }] })).toEqual({ deleted: [{ ...UNDO, feedIds: [feedId] }] });
    });

    test('accepts the largest undo a delete can answer with: MAX_UNDO_ENTRIES feeds across its categories', () => {
        const half = MAX_UNDO_ENTRIES / 2;
        const deleted = [
            { ...UNDO, feedIds: uuids(half) },
            { category: { ...UNDO.category, id: crypto.randomUUID() }, feedIds: uuids(MAX_UNDO_ENTRIES - half) },
        ];

        expect(categoriesUndoBody.parse({ deleted }).deleted).toHaveLength(2);
    });

    test.each([
        ['no deleted list', {}],
        ['an empty list', { deleted: [] }],
        ['more than MAX_CATEGORIES entries', { deleted: uuids(MAX_CATEGORIES + 1).map((id) => ({ ...UNDO, category: { ...UNDO.category, id } })) }],
        ['the same category twice', { deleted: [UNDO, UNDO] }],
        ['more than MAX_UNDO_ENTRIES feeds in total', { deleted: [
            { ...UNDO, feedIds: uuids(MAX_UNDO_ENTRIES) },
            { category: { ...UNDO.category, id: crypto.randomUUID() }, feedIds: uuids(1) },
        ] }],
        ['an entry that is not an object', { deleted: ['design'] }],
        ['a missing entry', { deleted: [null] }],
        ['no category', { deleted: [{ feedIds: [] }] }],
        ['a category id that is not a UUID', { deleted: [{ ...UNDO, category: { ...UNDO.category, id: 'design' } }] }],
        ['a negative position', { deleted: [{ ...UNDO, category: { ...UNDO.category, position: -1 } }] }],
        ['a fractional position', { deleted: [{ ...UNDO, category: { ...UNDO.category, position: 1.5 } }] }],
        ['a position past what Postgres can store', { deleted: [{ ...UNDO, category: { ...UNDO.category, position: 1e10 } }] }],
        ['a position sent as text', { deleted: [{ ...UNDO, category: { ...UNDO.category, position: '1' } }] }],
        ['a blank name', { deleted: [{ ...UNDO, category: { ...UNDO.category, name: ' ' } }] }],
        ['a name of zero-width spaces', { deleted: [{ ...UNDO, category: { ...UNDO.category, name: '\u200B' } }] }],
        ['a name with a control character', { deleted: [{ ...UNDO, category: { ...UNDO.category, name: 'a\u0007b' } }] }],
        ['an unknown color', { deleted: [{ ...UNDO, category: { ...UNDO.category, color: 'none' } }] }],
        ['no feedIds', { deleted: [{ category: UNDO.category }] }],
        ['too many feedIds in one entry', { deleted: [{ ...UNDO, feedIds: uuids(MAX_UNDO_ENTRIES + 1) }] }],
        ['a feed id that is not a UUID', { deleted: [{ ...UNDO, feedIds: ['feed'] }] }],
        ["the single delete's undo sent without the list around it", UNDO],
    ])('refuses %s', (_case, body) => {
        expect(isRefused(categoriesUndoBody, body)).toBe(true);
    });
});
