// The paths code compares, redirects to or builds from an id; plain links write theirs inline (typedRoutes checks both).
// A bare Route can't hold a dynamic page's path, so its builders cast once, as Next's typed-routes doc does.

import { UNCATEGORIZED } from '@frontpage/shared';
import type { Route } from 'next';

export const READER_HOME = '/user';

export const SETTINGS_HOME = '/user/settings';

export const SUBSCRIPTIONS_PAGE = '/user/settings/subscriptions';

export function readerCategoryHref(categoryId: string): Route {
    return `${READER_HOME}/c/${categoryId}` as Route;
}

export function readerFeedHref(feedId: string): Route {
    return `${READER_HOME}/f/${feedId}` as Route;
}

// Settings opened on one feed: its row is highlighted and its ⋯ focused. `subscriptionId` is a Subscription's id.
export function subscriptionFeedHref(subscriptionId: string): Route {
    return `${SUBSCRIPTIONS_PAGE}?view=feeds&feed=${encodeURIComponent(subscriptionId)}` as Route;
}

// Settings on the Feeds view, ready to move feeds into one category; `onlyUncategorized` filters to the feeds that
// aren't filed yet (pass it when Uncategorized has any).
export function subscriptionsMoveIntoHref(categoryId: string, { onlyUncategorized }: { onlyUncategorized: boolean }): Route {
    return `${SUBSCRIPTIONS_PAGE}?view=feeds&into=${encodeURIComponent(categoryId)}${onlyUncategorized ? `&category=${UNCATEGORIZED}` : ''}` as Route;
}

export function guestCategoryHref(categoryId: string): Route {
    return `/guest/c/${categoryId}` as Route;
}

// `next` is where to come back to once signed in; safeNextPath checks it on arrival.
export function signInHref(next?: string): Route {
    return next ? `/sign-in?next=${encodeURIComponent(next)}` : '/sign-in';
}
