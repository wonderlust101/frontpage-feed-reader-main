// The cookie that tells the server the reader's time zone, locale and first day of the week.

import { describe, expect, test } from 'bun:test';
import { DAY_OPTIONS_COOKIE, dayOptionsCookie, parseDayOptions } from '../../../src/features/items/day-options';

describe('the days’ cookie', () => {
    test('what the browser writes, the server reads', () => {
        const options = { timeZone: 'America/Argentina/Buenos_Aires', locale: 'es-AR', weekStart: 7 } as const;
        const [pair] = dayOptionsCookie(options).split('; ');

        expect(parseDayOptions(pair?.slice(DAY_OPTIONS_COOKIE.length + 1))).toEqual(options);
    });

    test.each([
        [undefined],
        [''],
        ['Europe/Berlin'],
        ['Europe/Berlin|de'],
        ['Europe/Berlin|de|0'],
        ['Europe/Berlin|de|8'],
        ['Nowhere/Land|de|1'],
        ['Europe/Berlin|not a locale|1'],
        // Well formed, but nobody's: the server would answer in its own language.
        ['Europe/Berlin|xx|1'],
    ])('a missing or edited one (%s) is none', (value) => {
        expect(parseDayOptions(value)).toBeNull();
    });
});
