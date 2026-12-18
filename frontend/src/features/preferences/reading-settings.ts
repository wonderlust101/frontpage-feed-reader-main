// The reading settings read as words: what differs from the defaults, each choice's label and the Settings home tile's
// line. Pure, so the page, the tile and the reader say the same thing.

import { READING_SETTINGS, type ReadingSettingKey } from './reader-preferences';

export type ReadingValues = { [Key in ReadingSettingKey]: (typeof READING_SETTINGS)[Key]['options'][number]['value'] };

// The Text tuner's four settings, in its order.
export type TextSetting = 'size' | 'face' | 'spacing' | 'length';

export type TextValues = Pick<ReadingValues, TextSetting>;

// In the table's order, which is the order every list of settings reads in.
export const READING_SETTING_KEYS = ['size', 'face', 'spacing', 'length', 'theme', 'contrast', 'motion', 'room'] as const satisfies readonly ReadingSettingKey[];

export const TEXT_SETTINGS = ['size', 'face', 'spacing', 'length'] as const satisfies readonly TextSetting[];

export const READING_DEFAULTS: ReadingValues = { size: 'auto', face: 'auto', spacing: 'auto', length: 'auto', theme: 'auto', contrast: 'auto', motion: 'auto', room: 'auto' };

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

// FRR-98's wording for the Reading tile: "Onest · Text 100% · Device theme".
export function tileLine(values: ReadingValues): string {
    return `${choiceLabel('face', values.face)} · Text ${choiceLabel('size', values.size)} · ${choiceLabel('theme', values.theme)} theme`;
}
