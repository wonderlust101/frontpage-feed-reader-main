// The guest's library source: the guest API without cookies, the device's read marks laid over every answer, and the
// categories, feeds and layouts built from the catalogue and the layout cookie, under the reader's keys.

import { categoryColor } from '@/features/categories/category-field-vars';
import { fieldOrNone } from '@/features/categories/fields';
import { guestCategoriesQuery, guestItemQuery, guestItemsQuery, guestPreferencesQuery, guestSubscriptionsQuery } from '@/features/guest/guest-query';
import { readMarks } from '@/features/guest/hooks/use-read-marks';
import { itemCountsQuery } from '@/lib/query/item-queries';
import { LIBRARY_PLACES, type LibrarySource } from './library-source';

export const GUEST_SOURCE: LibrarySource = {
    items: (scope, firstPage, unreadOnly = false) => guestItemsQuery(scope, firstPage, unreadOnly, readMarks),
    item: (scope, shortId, first = null) => guestItemQuery(scope, shortId, first, readMarks),
    counts: itemCountsQuery,
    categories: guestCategoriesQuery,
    subscriptions: guestSubscriptionsQuery,
    preferences: guestPreferencesQuery,
    isGuest: true,
    categoryColor: (category) => categoryColor(category.id, fieldOrNone(category.color).color),
    places: LIBRARY_PLACES,
};
