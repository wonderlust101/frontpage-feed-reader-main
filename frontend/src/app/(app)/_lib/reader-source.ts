// The signed-in reader's library source: the reader's own queries, read from the API with the session.

import { categoriesQuery } from '@/features/categories/categories-query';
import { fieldOrNone } from '@/features/categories/fields';
import { itemCountsQuery, itemQuery, itemsQuery } from '@/features/items/items-query';
import { preferencesQuery } from '@/features/preferences/preferences-query';
import { subscriptionsQuery } from '@/features/subscriptions/subscriptions-query';
import { LIBRARY_PLACES, type LibrarySource } from './library-source';

export const READER_SOURCE: LibrarySource = {
    items: itemsQuery,
    item: itemQuery,
    counts: itemCountsQuery,
    categories: categoriesQuery,
    subscriptions: subscriptionsQuery,
    preferences: preferencesQuery,
    isGuest: false,
    categoryColor: (category) => fieldOrNone(category.color).color,
    places: LIBRARY_PLACES,
};
