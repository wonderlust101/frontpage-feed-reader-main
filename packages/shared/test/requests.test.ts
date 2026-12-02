// The request schemas: what each accepts, what it cleans (trims, lowercases) and what it refuses. The backend turns any
// refusal into a 400 (backend/test/lib/validation.test.ts), so these tests only check accepted or refused.

import { describe, expect, test } from 'bun:test';
import { uuid } from '../src/requests';

const SAMPLE_UUID = '0b6f7e7c-3a4d-4f1e-9b8a-2c5d6e7f8a9b';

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
        expect(uuid.safeParse(value).success).toBe(false);
    });
});
