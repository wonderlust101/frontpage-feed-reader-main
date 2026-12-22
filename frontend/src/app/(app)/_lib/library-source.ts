// Where the shared list and reader screens read their lists from: the shell provides a source (the signed-in reader's
// today), so the same screens can show another visitor's library. Keys match the reader's, so cache peeks still meet.

import type { CategoryColor, ItemListResponse, ItemResponse } from '@frontpage/shared';
import { createContext, use } from 'react';
import type { categoriesQuery } from '@/features/categories/categories-query';
import type { itemCountsQuery, itemQuery, itemsQuery, ItemScope } from '@/features/items/items-query';
import type { preferencesQuery } from '@/features/preferences/preferences-query';
import type { subscriptionsQuery } from '@/features/subscriptions/subscriptions-query';

// Plain query options, never hooks, so a screen may read them from context (the React Compiler rule).
export interface LibrarySource {
    items: (scope: ItemScope, firstPage: ItemListResponse | null, unreadOnly?: boolean) => ReturnType<typeof itemsQuery>;
    item: (scope: ItemScope, shortId: string, first?: ItemResponse | null) => ReturnType<typeof itemQuery>;
    counts: typeof itemCountsQuery;
    categories: typeof categoriesQuery;
    subscriptions: typeof subscriptionsQuery;
    preferences: typeof preferencesQuery;
    // A category's colour as CSS: a guest's carries the device's own colour choice.
    categoryColor: (category: { id: string; color: CategoryColor | null }) => string;
    // A guest's catalogue always has feeds, whatever the feed list holds: no empty state offers a reader's actions.
    isGuest: boolean;
}

export const LibrarySourceContext = createContext<LibrarySource | null>(null);

export function useLibrarySource(): LibrarySource {
    const source = use(LibrarySourceContext);

    if (!source)
        throw new Error('useLibrarySource must be used inside a shell that provides a library source');

    return source;
}
