import { describe, expect, test } from 'bun:test';
import { isUtcTimestamp } from '../../src/lib/utc-timestamp';

describe('isUtcTimestamp', () => {
    test.each(['2026-03-01T10:00:00Z', '2026-03-01T10:00:00.1Z', '2026-03-01T10:00:00.123Z', '2026-03-01T10:00:00.123456Z', '2024-02-29T23:59:59Z'])(
        'accepts %p',
        (value) => {
            expect(isUtcTimestamp(value)).toBe(true);
        },
    );

    test.each([
        ['a date that does not exist', '2026-02-30T10:00:00Z'],
        ['no Z', '2026-03-01T10:00:00'],
        ['an offset instead of Z', '2026-03-01T10:00:00+00:00'],
        ['more than microseconds', '2026-03-01T10:00:00.1234567Z'],
        ['a date without a time', '2026-03-01'],
        ['a number Date.parse would accept', '1'],
        ['an empty string', ''],
    ])('rejects %s', (_case, value) => {
        expect(isUtcTimestamp(value)).toBe(false);
    });
});
