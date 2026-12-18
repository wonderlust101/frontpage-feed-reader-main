// Each reading setting's names and choices, in the order the settings show them. Each setting's "auto" option is its
// default, the one a new reader gets and the one labelled (Default); the CSS for the other values lives in styles/tokens.css.

export interface ReadingSettingInfo {
    // The short name, used everywhere.
    name: string;
    // The open panel's heading and the accessible names.
    fullName: string;
    options: readonly { value: string; label: string }[];
}

export const READING_SETTINGS = {
    size: {
        name: 'Size',
        fullName: 'Text size',
        options: [
            { value: '90', label: '90%' },
            { value: 'auto', label: '100%' },
            { value: '125', label: '125%' },
            { value: '150', label: '150%' },
            { value: '200', label: '200%' },
        ],
    },
    face: {
        name: 'Typeface',
        fullName: 'Typeface',
        options: [
            { value: 'auto', label: 'Onest' },
            { value: 'atkinson', label: 'Atkinson Hyperlegible' },
            { value: 'lexend', label: 'Lexend' },
        ],
    },
    spacing: {
        name: 'Spacing',
        fullName: 'Line spacing',
        options: [
            { value: 'tight', label: 'Tight' },
            { value: 'auto', label: 'Normal' },
            { value: 'loose', label: 'Loose' },
        ],
    },
    length: {
        name: 'Length',
        fullName: 'Line length',
        options: [
            { value: 'narrow', label: 'Narrow' },
            { value: 'auto', label: 'Standard' },
            { value: 'wide', label: 'Wide' },
        ],
    },
    theme: {
        name: 'Theme',
        fullName: 'Theme',
        options: [
            { value: 'auto', label: 'Device' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
        ],
    },
    contrast: {
        name: 'Contrast',
        fullName: 'Contrast',
        options: [
            { value: 'auto', label: 'Device' },
            { value: 'standard', label: 'Standard' },
            { value: 'more', label: 'High' },
        ],
    },
    motion: {
        name: 'Motion',
        fullName: 'Motion',
        options: [
            { value: 'auto', label: 'Device' },
            { value: 'reduce', label: 'Reduced' },
        ],
    },
    room: {
        name: 'Room between articles',
        fullName: 'Room between articles',
        options: [
            { value: 'compact', label: 'Compact' },
            { value: 'auto', label: 'Comfortable' },
            { value: 'spacious', label: 'Roomy' },
        ],
    },
} as const satisfies Record<string, ReadingSettingInfo>;

export type ReadingSettingKey = keyof typeof READING_SETTINGS;
