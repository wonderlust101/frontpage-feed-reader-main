// A guest's library in the signed-in shapes the shared screens read: each catalogue feed as a healthy subscription, the
// catalogue's categories with the device's unread counts, and the page layouts from the cookie.

import { CATEGORY_COLORS, HINTS, type CategoryColor, type CategoryListResponse, type GuestFeedListResponse, type GuestFeedSummary, type ItemCountsResponse, type PreferencesResponse, type SubscriptionListResponse } from '@frontpage/shared';
import { CATALOGUE } from '@frontpage/shared/catalogue';
import type { GuestLayouts } from './guest-layouts';

// What the shell's cache starts with; each list is null when the server couldn't read the feeds (the browser asks).
export interface GuestLists {
    feeds: GuestFeedListResponse | null;
    categories: CategoryListResponse | null;
    subscriptions: SubscriptionListResponse | null;
    preferences: PreferencesResponse;
}

// A guest "subscription" has no history of its own: these fixed values stand in.
const NO_DATE = '1970-01-01T00:00:00.000Z';

export function guestLists(feeds: GuestFeedListResponse | null, layouts: GuestLayouts): GuestLists {
    const preferences = guestPreferences(layouts);

    if (!feeds || feeds.feeds.length === 0)
        return { feeds: null, categories: null, subscriptions: null, preferences };

    return { feeds, categories: guestCategories(feeds.feeds, layouts, null), subscriptions: guestSubscriptions(feeds.feeds, layouts), preferences };
}

// Every catalogue feed, healthy, so nothing offers Settings. None at all means the API isn't seeded: an empty library
// would offer a reader's Add feed, so it is refused.
export function guestSubscriptions(feeds: readonly GuestFeedSummary[], layouts: GuestLayouts): SubscriptionListResponse {
    if (feeds.length === 0)
        throw new Error('The guest catalogue has no feeds');

    return {
        subscriptions: feeds.map((feed) => ({
            id: feed.id,
            feedId: feed.id,
            url: '',
            title: feed.title,
            slug: feed.slug,
            customTitle: null,
            feedTitle: feed.title,
            siteUrl: feed.siteUrl,
            iconUrl: feed.iconUrl,
            categoryId: feed.categoryId,
            health: 'active',
            lastSuccessAt: null,
            lastFetchedAt: null,
            lastError: null,
            createdAt: NO_DATE,
            pinPosition: null,
            layout: layouts.get(`f/${feed.id}`) ?? null,
        })),
    };
}

// `counts`: guestUnread's answer, or null while it isn't known (every count 0, which shows no pill).
export function guestCategories(feeds: readonly GuestFeedSummary[], layouts: GuestLayouts, counts: ItemCountsResponse | null): CategoryListResponse {
    const unreadOf = (feedId: string) => counts?.feeds.find((feed) => feed.feedId === feedId)?.unread ?? 0;

    return {
        categories: CATALOGUE.map((category, position) => ({
            id: category.id,
            // A catalogue category's id is already a slug.
            slug: category.id,
            name: category.name,
            color: (CATEGORY_COLORS as readonly string[]).includes(category.preset) ? (category.preset as CategoryColor) : null,
            position,
            pinPosition: null,
            layout: layouts.get(`c/${category.id}`) ?? null,
            unread: counts?.categories.find((entry) => entry.categoryId === category.id)?.unread ?? 0,
        })),
        uncategorized: null,
        feeds: feeds.map((feed) => ({ feedId: feed.id, unread: unreadOf(feed.id) })),
        unreadTotal: counts?.total.unread ?? 0,
        itemTotal: counts?.total.items ?? 0,
    };
}

export function guestPreferences(layouts: GuestLayouts): PreferencesResponse {
    // Guests get no welcome, tours or tips, and their list is never swapped for pictures.
    return { preferences: { layout: layouts.get('all') ?? 'list', uncategorizedLayout: null, isLayoutPicked: true, seen: [...HINTS] } };
}

// The lists with each page's layout from `layouts` (after a change), everything else kept.
export function withGuestLayouts(lists: { categories?: CategoryListResponse; subscriptions?: SubscriptionListResponse }, layouts: GuestLayouts) {
    return {
        categories: lists.categories && { ...lists.categories, categories: lists.categories.categories.map((category) => ({ ...category, layout: layouts.get(`c/${category.id}`) ?? null })) },
        subscriptions: lists.subscriptions && { subscriptions: lists.subscriptions.subscriptions.map((feed) => ({ ...feed, layout: layouts.get(`f/${feed.feedId}`) ?? null })) },
    };
}
