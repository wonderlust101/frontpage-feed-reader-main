// The reading settings in words: what changed and the Settings tile's line.

import { describe, expect, test } from 'bun:test';
import { READING_SETTINGS } from '../../../src/features/preferences/reader-preferences';
import {
    changedSettings,
    isChoiceOf,
    READING_DEFAULTS,
    READING_SETTING_KEYS,
    tileLine,
    type ReadingValues,
} from '../../../src/features/preferences/reading-settings';

const CHANGED: ReadingValues = { ...READING_DEFAULTS, motion: 'reduce', face: 'lexend', spacing: 'loose' };

describe('reading settings in words', () => {
    test('the key list is the table, in its order', () => {
        expect(Object.keys(READING_SETTINGS)).toEqual([...READING_SETTING_KEYS]);
    });

    test('lists what changed, in table order', () => {
        expect(changedSettings(READING_DEFAULTS)).toEqual([]);
        expect(changedSettings(CHANGED)).toEqual(['face', 'spacing', 'motion']);
    });

    test('the tile line reads Typeface · Text N% · X theme', () => {
        expect(tileLine(READING_DEFAULTS)).toBe('Onest · Text 100% · Device theme');
        expect(tileLine({ ...READING_DEFAULTS, face: 'lexend', size: '200', theme: 'dark' })).toBe('Lexend · Text 200% · Dark theme');
    });

    test("a value is a setting's choice only if the table lists it", () => {
        expect(isChoiceOf('size', '150')).toBe(true);
        expect(isChoiceOf('size', 'xl')).toBe(false);
    });
});
