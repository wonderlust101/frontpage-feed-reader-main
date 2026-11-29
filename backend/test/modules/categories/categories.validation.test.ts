// Request validation for the categories routes: ids, names, colors, the reorder list and the undo body, including every rejection.

import { describe, expect, test } from 'bun:test';
import { MAX_CATEGORIES, MAX_CATEGORY_NAME_LENGTH, MAX_UNDO_ENTRIES, type CategoryUndo } from '@frontpage/shared';
import {
    parseCategoryId,
    parseCategoryUndo,
    parseCreateCategoryRequest,
    parseReorderRequest,
    parseUpdateCategoryRequest,
} from '../../../src/modules/categories/categories.validation';
import { httpErrorThrownBy } from '../../helpers/errors';
import { SAMPLE_UUID } from '../../helpers/factories';

const UNDO: CategoryUndo = { category: { id: SAMPLE_UUID, name: 'Design', color: 'sky', position: 2 }, feedIds: [] };

// `count` distinct UUIDs.
function uuids(count: number): string[] {
    return Array.from({ length: count }, () => crypto.randomUUID());
}

describe('parseCategoryId', () => {
    test('accepts a UUID in any case and lowercases it', () => {
        expect(parseCategoryId(SAMPLE_UUID.toUpperCase())).toBe(SAMPLE_UUID);
    });

    test.each(['not-a-uuid', '', 'order'])('%p → 404 category_not_found, like an id that is not yours', (value) => {
        expect(httpErrorThrownBy(() => parseCategoryId(value))).toMatchObject({ status: 404, code: 'category_not_found' });
    });
});

describe('parseCreateCategoryRequest', () => {
    test('trims the name and drops unknown fields', () => {
        expect(parseCreateCategoryRequest({ name: '  Design  ', userId: 'someone-else', position: 0 })).toEqual({ name: 'Design' });
    });

    test('keeps a brand color or null', () => {
        expect(parseCreateCategoryRequest({ name: 'A', color: 'lemon' })).toEqual({ name: 'A', color: 'lemon' });
        expect(parseCreateCategoryRequest({ name: 'A', color: null })).toEqual({ name: 'A', color: null });
    });

    test('accepts a name of exactly the maximum length, measured after trimming', () => {
        const name = 'x'.repeat(MAX_CATEGORY_NAME_LENGTH);

        expect(parseCreateCategoryRequest({ name: ` ${name} ` })).toEqual({ name });
    });

    test.each([undefined, '', '   ', 42, 'x'.repeat(MAX_CATEGORY_NAME_LENGTH + 1)])('name %p → 400 bad_request', (name) => {
        expect(httpErrorThrownBy(() => parseCreateCategoryRequest({ name }))).toMatchObject({ status: 400, code: 'bad_request' });
    });

    // "none" is the frontend's id for No color; the API stores that as null.
    test.each(['none', 'red', 'LEMON', 3, {}])('color %p → 400 bad_request', (color) => {
        expect(httpErrorThrownBy(() => parseCreateCategoryRequest({ name: 'A', color }))).toMatchObject({ status: 400, code: 'bad_request' });
    });

    // An array entry is wrapped, or test.each would spread it into arguments.
    test.each([undefined, null, [[]], 'Design'])('body %p → 400 bad_request', (body) => {
        expect(httpErrorThrownBy(() => parseCreateCategoryRequest(body))).toMatchObject({ status: 400, code: 'bad_request' });
    });
});

describe('parseUpdateCategoryRequest', () => {
    test('takes a name, a color or both', () => {
        expect(parseUpdateCategoryRequest({ name: ' Dev ' })).toEqual({ name: 'Dev' });
        expect(parseUpdateCategoryRequest({ color: null })).toEqual({ color: null });
        expect(parseUpdateCategoryRequest({ name: 'Dev', color: 'rose' })).toEqual({ name: 'Dev', color: 'rose' });
    });

    test('nothing to change → 400 bad_request', () => {
        expect(httpErrorThrownBy(() => parseUpdateCategoryRequest({ position: 3 }))).toMatchObject({ status: 400, code: 'bad_request' });
    });

    test('a bad name or color → 400 bad_request', () => {
        expect(httpErrorThrownBy(() => parseUpdateCategoryRequest({ name: '' }))).toMatchObject({ status: 400 });
        expect(httpErrorThrownBy(() => parseUpdateCategoryRequest({ color: 'none' }))).toMatchObject({ status: 400 });
    });
});

describe('parseReorderRequest', () => {
    test('keeps the order and lowercases the ids', () => {
        const [first, second] = uuids(2) as [string, string];

        expect(parseReorderRequest({ ids: [second.toUpperCase(), first] })).toEqual({ ids: [second, first] });
    });

    test.each([
        ['not a list', SAMPLE_UUID],
        ['an empty list', []],
        ['more than MAX_CATEGORIES ids', uuids(MAX_CATEGORIES + 1)],
        ['a value that is not a UUID', [SAMPLE_UUID, 'design']],
        ['the same id twice, in different case', [SAMPLE_UUID, SAMPLE_UUID.toUpperCase()]],
    ])('%s → 400 bad_request', (_case, ids) => {
        expect(httpErrorThrownBy(() => parseReorderRequest({ ids }))).toMatchObject({ status: 400, code: 'bad_request' });
    });
});

describe('parseCategoryUndo', () => {
    test('passes a well-formed undo through, lowercasing ids', () => {
        const feedId = crypto.randomUUID();

        expect(parseCategoryUndo({ ...UNDO, feedIds: [feedId.toUpperCase()] })).toEqual({ ...UNDO, feedIds: [feedId] });
    });

    test('accepts the largest undo DELETE can answer with', () => {
        expect(parseCategoryUndo({ ...UNDO, feedIds: uuids(MAX_UNDO_ENTRIES) }).feedIds).toHaveLength(MAX_UNDO_ENTRIES);
    });

    test.each([
        ['no category', { feedIds: [] }],
        ['a category id that is not a UUID', { ...UNDO, category: { ...UNDO.category, id: 'design' } }],
        ['a negative position', { ...UNDO, category: { ...UNDO.category, position: -1 } }],
        ['a fractional position', { ...UNDO, category: { ...UNDO.category, position: 1.5 } }],
        ['a position past what Postgres can store', { ...UNDO, category: { ...UNDO.category, position: 1e10 } }],
        ['a position sent as text', { ...UNDO, category: { ...UNDO.category, position: '1' } }],
        ['a blank name', { ...UNDO, category: { ...UNDO.category, name: ' ' } }],
        ['an unknown color', { ...UNDO, category: { ...UNDO.category, color: 'none' } }],
        ['no feedIds', { category: UNDO.category }],
        ['too many feedIds', { ...UNDO, feedIds: uuids(MAX_UNDO_ENTRIES + 1) }],
        ['a feed id that is not a UUID', { ...UNDO, feedIds: ['feed'] }],
    ])('%s → 400 bad_request', (_case, body) => {
        expect(httpErrorThrownBy(() => parseCategoryUndo(body))).toMatchObject({ status: 400, code: 'bad_request' });
    });
});
