import { describe, expect, test } from 'bun:test';
import { isUuid, parseUuidList } from '../../src/lib/uuid';
import { httpErrorThrownBy } from '../helpers/errors';
import { SAMPLE_UUID } from '../helpers/factories';

describe('isUuid', () => {
    test('accepts a UUID in lower or upper case', () => {
        expect(isUuid(SAMPLE_UUID)).toBe(true);
        expect(isUuid(SAMPLE_UUID.toUpperCase())).toBe(true);
    });

    test.each([
        ['an empty string', ''],
        ['one character short', SAMPLE_UUID.slice(1)],
        ['one character long', `${SAMPLE_UUID}a`],
        ['a missing hyphen', SAMPLE_UUID.replace('-', '0')],
        ['braces around it', `{${SAMPLE_UUID}}`],
        ['a non-hex character', SAMPLE_UUID.replace('b', 'g')],
        ['surrounding spaces', ` ${SAMPLE_UUID} `],
    ])('rejects %s', (_case, value) => {
        expect(isUuid(value)).toBe(false);
    });

    test('rejects values that are not strings', () => {
        expect(isUuid(42)).toBe(false);
        expect(isUuid(null)).toBe(false);
        expect(isUuid(undefined)).toBe(false);
        expect(isUuid([SAMPLE_UUID])).toBe(false);
    });
});

describe('parseUuidList', () => {
    test('lowercases the ids and keeps their order', () => {
        const other = crypto.randomUUID();

        expect(parseUuidList([other, SAMPLE_UUID.toUpperCase()], 'ids', 5, 1)).toEqual([other, SAMPLE_UUID]);
    });

    test('accepts lists of exactly min and exactly max ids', () => {
        expect(parseUuidList([], 'ids', 2, 0)).toEqual([]);
        expect(parseUuidList([SAMPLE_UUID, crypto.randomUUID()], 'ids', 2, 1)).toHaveLength(2);
    });

    test.each([
        ['not a list', SAMPLE_UUID],
        ['fewer than min', []],
        ['more than max', [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()]],
        ['a value that is not a UUID', [SAMPLE_UUID, 'design']],
        ['a value that is not a string', [42]],
        ['the same id twice, in different case', [SAMPLE_UUID, SAMPLE_UUID.toUpperCase()]],
    ])('%s → 400 bad_request naming the field', (_case, value) => {
        const error = httpErrorThrownBy(() => parseUuidList(value, 'ids', 2, 1));

        expect(error).toMatchObject({ status: 400, code: 'bad_request' });
        expect(error.message).toStartWith('ids ');
    });
});
