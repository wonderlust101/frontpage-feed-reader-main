// The reading settings read as words: what differs from the defaults, the Reading page's live line, the reset's tags and
// the Settings home tile's line. Pure, so the page, the tile and the reader say the same thing.

import { READING_SETTINGS, type ReadingSettingKey } from './reader-preferences';

export type ReadingValues = { [Key in ReadingSettingKey]: (typeof READING_SETTINGS)[Key]['options'][number]['value'] };

// The Text tuner's four settings, in its order.
export type TextSetting = 'size' | 'face' | 'spacing' | 'length';

export type TextValues = Pick<ReadingValues, TextSetting>;

export interface ResetTag {
    name: string;
    // "Lexend → Onest": the value now, then the default it goes back to.
    change: string;
}

// In the table's order, which is the order every list of settings reads in.
export const READING_SETTING_KEYS = ['size', 'face', 'spacing', 'length', 'theme', 'contrast', 'motion', 'room'] as const satisfies readonly ReadingSettingKey[];

export const TEXT_SETTINGS = ['size', 'face', 'spacing', 'length'] as const satisfies readonly TextSetting[];

export const READING_DEFAULTS: ReadingValues = { size: 'auto', face: 'auto', spacing: 'auto', length: 'auto', theme: 'auto', contrast: 'auto', motion: 'auto', room: 'auto' };

// How the live line names a changed setting, from its choice's label.
const LIVE_WORDS: Record<ReadingSettingKey, (label: string) => string> = {
    size: (label) => `Text ${label}`,
    face: (label) => label,
    spacing: (label) => `${label} spacing`,
    length: (label) => `${label} lines`,
    theme: (label) => `${label} theme`,
    contrast: (label) => `${label} contrast`,
    motion: (label) => `${label} motion`,
    room: (label) => `${label} lists`,
};

export function changedSettings(values: ReadingValues): ReadingSettingKey[] {
    return READING_SETTING_KEYS.filter((key) => values[key] !== 'auto');
}

// The label a setting's choice shows ("125%", "Lexend", "Device").
export function choiceLabel(key: ReadingSettingKey, value: string): string {
    return choicesOf(key).find((option) => option.value === value)?.label ?? value;
}

// A setting's choices with plain string values, for code that works on any setting.
export function choicesOf(key: ReadingSettingKey): readonly { value: string; label: string }[] {
    return READING_SETTINGS[key].options;
}

// Whether `value` is one of `key`'s choices, so a radio's value can be handed on as that setting's type.
export function isChoiceOf<Key extends ReadingSettingKey>(key: Key, value: string): value is ReadingValues[Key] {
    return choicesOf(key).some((option) => option.value === value);
}

// `isFaceFailed`: the chosen typeface didn't load, so the page shows Onest in its place.
export function liveLine(values: ReadingValues, { isFaceFailed }: { isFaceFailed: boolean }): string {
    const changed = changedSettings(values).map((key) => {
        const words = LIVE_WORDS[key](choiceLabel(key, values[key]));

        return key === 'face' && isFaceFailed ? `${words} (showing Onest)` : words;
    });

    return changed.length === 0 ? 'Default settings' : changed.join(' · ');
}

export function resetTags(values: ReadingValues): ResetTag[] {
    return changedSettings(values).map((key) => ({
        name: READING_SETTINGS[key].name,
        change: `${choiceLabel(key, values[key])} → ${choiceLabel(key, 'auto')}`,
    }));
}

// FRR-98's wording for the Reading tile: "Onest · Text 100% · Device theme".
export function tileLine(values: ReadingValues): string {
    return `${choiceLabel('face', values.face)} · Text ${choiceLabel('size', values.size)} · ${choiceLabel('theme', values.theme)} theme`;
}
