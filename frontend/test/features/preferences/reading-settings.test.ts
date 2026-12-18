// The reading settings in words: the live line, the reset's tags and the Settings tile's line.

import { describe, expect, test } from 'bun:test';
import { READING_SETTINGS } from '../../../src/features/preferences/reader-preferences';
import {
    changedSettings,
    isChoiceOf,
    liveLine,
    READING_DEFAULTS,
    READING_SETTING_KEYS,
    resetTags,
    tileLine,
    type ReadingValues,
} from '../../../src/features/preferences/reading-settings';

const CHANGED: ReadingValues = { ...READING_DEFAULTS, motion: 'reduce', face: 'lexend', spacing: 'loose' };

describe('reading settings in words', () => {
    test('the key list is the table, in its order', () => {
        expect(Object.keys(READING_SETTINGS)).toEqual([...READING_SETTING_KEYS]);
    });

    test('no changes reads "Default settings"', () => {
        expect(changedSettings(READING_DEFAULTS)).toEqual([]);
        expect(liveLine(READING_DEFAULTS, { isFaceFailed: false })).toBe('Default settings');
    });

    test('lists changes in table order', () => {
        expect(liveLine(CHANGED, { isFaceFailed: false })).toBe('Lexend · Loose spacing · Reduced motion');
    });

    test('names every kind of change', () => {
        const all: ReadingValues = { size: '125', face: 'atkinson', spacing: 'tight', length: 'wide', theme: 'dark', contrast: 'more', motion: 'reduce', room: 'spacious' };

        expect(liveLine(all, { isFaceFailed: false })).toBe(
            'Text 125% · Atkinson Hyperlegible · Tight spacing · Wide lines · Dark theme · High contrast · Reduced motion · Roomy lists',
        );
    });

    test('a failed face says (showing Onest)', () => {
        expect(liveLine(CHANGED, { isFaceFailed: true })).toBe('Lexend (showing Onest) · Loose spacing · Reduced motion');
    });

    test('reset tags read now → default', () => {
        expect(resetTags(CHANGED)).toEqual([
            { name: 'Typeface', change: 'Lexend → Onest' },
            { name: 'Spacing', change: 'Loose → Normal' },
            { name: 'Motion', change: 'Reduced → Device' },
        ]);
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
