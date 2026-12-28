// The library source of an article read on Discover: the guest API's public reads, saying nothing of what was read, and
// every way on leading to Discover. Only for a page with a query client of its own: its lists have the reader's keys.

import type { Route } from 'next';
import { fieldOrNone } from '@/features/categories/fields';
import { guestItemQuery, guestItemsQuery } from '@/features/guest/guest-query';
import type { ReadMarks } from '@/features/guest/read-marks';
import { DISCOVER_PAGE, discoverArticleHref } from '@/lib/routes';
import { GUEST_SOURCE } from './guest-source';
import type { LibraryPlaces, LibrarySource } from './library-source';

export const DISCOVER_PLACES: LibraryPlaces = {
    list: () => DISCOVER_PAGE,
    article: (scope, shortId) => (scope.kind === 'all' ? DISCOVER_PAGE : discoverArticleHref(scope.slug, shortId)),
    feed: (slug) => `${DISCOVER_PAGE}?feed=${slug}` as Route,
    category: (slug) => `${DISCOVER_PAGE}#${slug}` as Route,
    back: 'Discover',
};

// This device's marks are a guest's, from before signing in.
const NOTHING_READ: ReadMarks = { version: 1, start: new Date(0).toISOString(), cutoffs: {}, marks: {} };

const nothingRead = () => NOTHING_READ;

// Not a guest: the page is a reader's, with a reader's settings and no offer of an account.
export const DISCOVER_SOURCE: LibrarySource = {
    ...GUEST_SOURCE,
    items: (scope, firstPage, unreadOnly = false) => guestItemsQuery(scope, firstPage, unreadOnly, nothingRead),
    item: (scope, shortId, first = null) => guestItemQuery(scope, shortId, first, nothingRead),
    isGuest: false,
    categoryColor: (category) => fieldOrNone(category.color).color,
    places: DISCOVER_PLACES,
};
