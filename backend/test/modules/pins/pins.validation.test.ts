// The pin position inside an undo, still parsed by hand until the undo parsers move to Zod.

import { describe, expect, test } from 'bun:test';
import { parsePinPosition } from '../../../src/modules/pins/pins.validation';
import { httpErrorThrownBy } from '../../helpers/errors';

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
