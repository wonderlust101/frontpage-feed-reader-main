// The paths code compares, redirects to or builds from an id; plain links write theirs inline (typedRoutes checks both).
// A bare Route can't hold a dynamic page's path, so its builders cast once, as Next's typed-routes doc does.

import { UNCATEGORIZED } from '@frontpage/shared';
import type { Route } from 'next';

// An article list's scope, the shape of features/items' ItemScope (shared code can't import a feature).
type ItemScope = { kind: 'all' } | { kind: 'category' | 'feed'; id: string };

export const READER_HOME = '/feed';

export const SETTINGS_HOME = '/settings';

export const SUBSCRIPTIONS_PAGE = '/settings/subscriptions';

export const READING_PAGE = '/settings/reading';

// Settings' home or one of its pages (not a path that only starts with the same letters).
export function isSettingsPath(pathname: string): boolean {
    return pathname === SETTINGS_HOME || pathname.startsWith(`${SETTINGS_HOME}/`);
}

// A page only a signed-in visitor can open (Settings, the account pages); `path` may carry a query or hash.
export function isSignedInOnlyPath(path: string): boolean {
    const [pathname = ''] = path.split(/[?#]/);

    return isSettingsPath(pathname) || pathname === '/account' || pathname.startsWith('/account/');
}

export function readerCategoryHref(categoryId: string): Route {
    return `/c/${categoryId}` as Route;
}

export function readerFeedHref(feedId: string): Route {
    return `/f/${feedId}` as Route;
}

// The reader's list page for a scope.
export function readerListHref(scope: ItemScope): Route {
    return (scope.kind === 'all' ? READER_HOME : `/${scope.kind === 'category' ? 'c' : 'f'}/${scope.id}`) as Route;
}

// One article, read inside its list: the neighbours come from the scope in the address.
export function readerArticleHref(scope: ItemScope, itemId: string): Route {
    return `${scope.kind === 'all' ? READER_HOME : readerListHref(scope)}/a/${itemId}` as Route;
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

// Where an expired or invalid session ends: signs out, then loads `next` as a guest (safeNextPath checks it on arrival).
export function signedOutHref(next: string): Route {
    return `/signed-out?next=${encodeURIComponent(next)}` as Route;
}

// `next` is where to come back to once signed in; safeNextPath checks it on arrival.
export function signInHref(next?: string): Route {
    return next ? `/sign-in?next=${encodeURIComponent(next)}` : '/sign-in';
}
