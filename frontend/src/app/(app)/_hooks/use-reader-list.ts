'use client';

// The reader's names and colours from the cached lists: a category's (Uncategorized is built in), and the list an
// article is read in, so a rename or recolour shows at once.

import { UNCATEGORIZED } from '@frontpage/shared';
import { useQuery } from '@tanstack/react-query';
import { fieldOrNone, NO_FIELD } from '@/features/categories/fields';
import { UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import type { ItemScope } from '@/features/items/items-query';
import { useLibrarySource } from '../_lib/library-source';

export interface ReaderCategoryLook {
    id: string;
    name: string;
    color: string;
    icon?: 'empty-inbox';
}

// undefined: no category to show (unknown, or no longer the reader's). null is Uncategorized.
export function useCategory(categoryId: string | null | undefined): ReaderCategoryLook | undefined {
    const source = useLibrarySource();
    const { data } = useQuery(source.categories);

    if (categoryId === undefined)
        return undefined;

    if (categoryId === null || categoryId === UNCATEGORIZED)
        return { id: UNCATEGORIZED, name: UNCATEGORIZED_NAME, color: NO_FIELD.color, icon: 'empty-inbox' };

    const category = data?.categories.find((entry) => entry.id === categoryId);

    return category && { id: category.id, name: category.name, color: fieldOrNone(category.color).color };
}

// A list's name before the lists have loaded.
export const UNNAMED_LIST = 'this list';

// All items, a category, or a feed (in its category's colour).
export function useReaderList(scope: ItemScope): { name: string; color: string } {
    const source = useLibrarySource();
    const { data: subscriptions } = useQuery(source.subscriptions);
    const feed = scope.kind === 'feed' ? subscriptions?.subscriptions.find((entry) => entry.feedId === scope.id) : undefined;
    const category = useCategory(scope.kind === 'category' ? scope.id : feed?.categoryId);

    if (scope.kind === 'all')
        return { name: 'All items', color: 'var(--color-field-lemon)' };

    return { name: (scope.kind === 'feed' ? feed?.title : category?.name) ?? UNNAMED_LIST, color: category?.color ?? NO_FIELD.color };
}
