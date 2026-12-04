// Lemon is Frontpage's own color, yet readers may give it to categories too. NO_FIELD ("No color") behaves exactly
// like the colored fields, so PICKABLE_FIELDS lists it first. `onColor` is the text color on a filled surface.

import type { CategoryColor } from '@frontpage/shared';

export type FieldId = CategoryColor | 'none';

export interface Field {
    id: FieldId;
    name: string;
    color: string;
    onColor: string;
}

// A category as the capsule filter and switch draw it.
export interface CapsuleCategory { id: string; name: string; field: Pick<Field, 'id' | 'color' | 'onColor'> }

export type FieldChoices = Record<string, FieldId>;

const ON_FIELD = 'var(--color-on-field)';

export const BRAND_FIELD: Field = {
    id: 'lemon',
    name: 'Lemon',
    color: 'var(--color-field-lemon)',
    onColor: ON_FIELD,
};

export const FIELDS: Field[] = [
    BRAND_FIELD,
    {
        id: 'coral',
        name: 'Coral',
        color: 'var(--color-field-coral)',
        onColor: ON_FIELD,
    },
    {
        id: 'sky',
        name: 'Sky',
        color: 'var(--color-field-sky)',
        onColor: ON_FIELD,
    },
    {
        id: 'leaf',
        name: 'Leaf',
        color: 'var(--color-field-leaf)',
        onColor: ON_FIELD,
    },
    {
        id: 'lilac',
        name: 'Lilac',
        color: 'var(--color-field-lilac)',
        onColor: ON_FIELD,
    },
    {
        id: 'tangerine',
        name: 'Tangerine',
        color: 'var(--color-field-tangerine)',
        onColor: ON_FIELD,
    },
    {
        id: 'aqua',
        name: 'Aqua',
        color: 'var(--color-field-aqua)',
        onColor: ON_FIELD,
    },
    {
        id: 'rose',
        name: 'Rose',
        color: 'var(--color-field-rose)',
        onColor: ON_FIELD,
    },
];

export const NO_FIELD: Field = {
    id: 'none',
    name: 'No color',
    color: 'var(--color-field-none)',
    onColor: ON_FIELD,
};

export const PICKABLE_FIELDS = [NO_FIELD, ...FIELDS];

const FIELD_BY_ID = new Map<string, Field>(PICKABLE_FIELDS.map((field) => [field.id, field]));

// The reader's choice, else the category's preset, else "No color".
export function assignFields<Id extends string>(categoryIds: readonly Id[], choices: FieldChoices, presets: FieldChoices = {}): Record<Id, Field> {
    return Object.fromEntries(categoryIds.map((id) => [id, categoryFieldById(choices[id]) ?? categoryFieldById(presets[id]) ?? NO_FIELD])) as Record<Id, Field>;
}

export function categoryFieldById(id: string | null | undefined): Field | undefined {
    return id ? FIELD_BY_ID.get(id) : undefined;
}

// "No color" for a missing or unknown id.
export function fieldOrNone(id: string | null | undefined): Field {
    return categoryFieldById(id) ?? NO_FIELD;
}
