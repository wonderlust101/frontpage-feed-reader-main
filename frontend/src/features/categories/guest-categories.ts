// The guest's categories come from the shared catalogue, which the backend also seeds from.

import { CATALOGUE } from '@frontpage/shared/catalogue';
import { categoryColor } from './category-field-vars';
import { fieldOrNone, type FieldId } from './fields';

interface GuestCategory {
    id: string;
    name: string;
    preset: FieldId;
    sources: readonly string[];
}

export const GUEST_CATEGORIES: readonly GuestCategory[] = CATALOGUE.map(({ id, name, preset, feeds }) => ({
    id,
    name,
    preset: fieldOrNone(preset).id,
    sources: feeds.map((feed) => feed.title),
}));

export type GuestCategoryId = string;

export function findGuestCategory(id: string) {
    return GUEST_CATEGORIES.find((category) => category.id === id);
}

// The guest's chosen color when one is saved, else the category's preset.
export function guestCategoryColor(category: Pick<GuestCategory, 'id' | 'preset'>): string {
    return categoryColor(category.id, fieldOrNone(category.preset).color);
}
