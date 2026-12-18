// The reading settings' table: one default each, and every other choice is one the early script lets through.

import { expect, test } from 'bun:test';
import { READING_SETTINGS, type ReadingSettingKey } from '../../../src/features/preferences/reader-preferences';
import { SAVED_PREFERENCES } from '../../../src/lib/preferences/saved-preferences';

const SAVED_AS: Record<ReadingSettingKey, keyof typeof SAVED_PREFERENCES> = {
    size: 'textSize',
    face: 'readingFace',
    spacing: 'leading',
    length: 'measure',
    theme: 'theme',
    contrast: 'contrast',
    motion: 'motion',
    room: 'density',
};

test('every setting has exactly one auto option', () => {
    const autoCounts = Object.values(READING_SETTINGS).map((setting) => setting.options.filter((option) => option.value === 'auto').length);

    expect(autoCounts).toEqual(Object.values(READING_SETTINGS).map(() => 1));
});

test("option values match SAVED_PREFERENCES' allowlist", () => {
    for (const [key, setting] of Object.entries(READING_SETTINGS)) {
        const values: string[] = setting.options.map((option) => option.value).filter((value) => value !== 'auto');
        const allowed: readonly string[] = SAVED_PREFERENCES[SAVED_AS[key as ReadingSettingKey]].values;

        expect(values.toSorted()).toEqual(allowed.toSorted());
    }
});

test('text size steps run from 90% to 200%', () => {
    expect(READING_SETTINGS.size.options.map((step) => step.label)).toEqual(['90%', '100%', '125%', '150%', '200%']);
});
