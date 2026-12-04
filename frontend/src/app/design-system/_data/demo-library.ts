// The design system page's sample library, as a category's quick actions edit it. Every edit returns a new library.

import type { FieldId } from '@/features/categories/fields';

export interface LibraryCategory {
    id: string;
    name: string;
    fieldId: FieldId;
    feeds: string[];
}

export interface Library {
    categories: LibraryCategory[];
    uncategorized: string[];
}

export function updateCategory(library: Library, id: string, changes: Partial<Pick<LibraryCategory, 'name' | 'fieldId'>>): Library {
    return { ...library, categories: library.categories.map((category) => (category.id === id ? { ...category, ...changes } : category)) };
}

// Its feeds move to Uncategorized, as deleting a category does in the database.
export function deleteCategory(library: Library, id: string): Library {
    const removed = library.categories.find((category) => category.id === id);

    return {
        categories: library.categories.filter((category) => category.id !== id),
        uncategorized: [...library.uncategorized, ...(removed?.feeds ?? [])],
    };
}
