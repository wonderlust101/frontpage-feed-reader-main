// Pin requests arrive from the client, so every pair is checked before it reaches Postgres.

import { describe, expect, test } from 'bun:test';
import { MAX_PINS } from '@frontpage/shared';
import { parsePinPosition, parsePinsRequest } from '../../../src/modules/pins/pins.validation';
import { httpErrorThrownBy } from '../../helpers/errors';
import { SAMPLE_UUID } from '../../helpers/factories';

const OTHER_UUID = '9b2d6c1e-4f3a-4e8b-a1c2-d3e4f5a6b7c8';

describe('parsePinsRequest', () => {
    test('keeps categories and feeds in the order sent, ids lowercased', () => {
        const pins = [
            { type: 'feed', id: OTHER_UUID.toUpperCase() },
            { type: 'category', id: SAMPLE_UUID },
        ];

        expect(parsePinsRequest({ pins })).toEqual({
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

        expect(parsePinsRequest({ pins }).pins).toHaveLength(2);
    });

    test.each([
        ['no list', {}],
        ['not a list', { pins: 'all' }],
        ['an empty list', { pins: [] }],
        ['an unknown type', { pins: [{ type: 'item', id: SAMPLE_UUID }] }],
        ['a malformed id', { pins: [{ type: 'feed', id: 'banana' }] }],
        ['a missing entry', { pins: [null] }],
        ['the same pin twice', { pins: [{ type: 'feed', id: SAMPLE_UUID }, { type: 'feed', id: SAMPLE_UUID.toUpperCase() }] }],
    ])('rejects %s with 400', (_case, body) => {
        expect(httpErrorThrownBy(() => parsePinsRequest(body))).toMatchObject({ status: 400, code: 'bad_request' });
    });

    test(`takes up to ${MAX_PINS} pins and rejects one more`, () => {
        const pins = Array.from({ length: MAX_PINS + 1 }, () => ({ type: 'category', id: crypto.randomUUID() }));

        expect(parsePinsRequest({ pins: pins.slice(0, MAX_PINS) }).pins).toHaveLength(MAX_PINS);
        expect(httpErrorThrownBy(() => parsePinsRequest({ pins }))).toMatchObject({ status: 400, code: 'bad_request' });
    });
});

describe('parsePinPosition', () => {
    test('a missing or null position is null: an undo from before pins existed still restores', () => {
        expect(parsePinPosition(undefined)).toBeNull();
        expect(parsePinPosition(null)).toBeNull();
    });

    test('keeps a whole number of 0 or more', () => {
        expect(parsePinPosition(0)).toBe(0);
        expect(parsePinPosition(7)).toBe(7);
    });

    test.each([['a negative number', -1], ['a fraction', 1.5], ['text', '2'], ['past the integer range', 2 ** 31]])('rejects %s with 400', (_case, value) => {
        expect(httpErrorThrownBy(() => parsePinPosition(value))).toMatchObject({ status: 400, code: 'bad_request' });
    });
});
