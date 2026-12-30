// The paths code compares, redirects to or builds from a slug; plain links write theirs inline (typedRoutes checks both).
// A bare Route can't hold a dynamic page's path, so its builders cast once, as Next's typed-routes doc does.

import { UNCATEGORIZED } from '@frontpage/shared';
import type { Route } from 'next';

// An article list's scope, the shape of features/items' ItemScope (shared code can't import a feature).
type ItemScope = { kind: 'all' } | { kind: 'category' | 'feed'; slug: string };

export const READER_HOME = '/all';

export const DISCOVER_PAGE = '/discover';

export const SETTINGS_HOME = '/settings';

export const SUBSCRIPTIONS_PAGE = '/settings/subscriptions';

export const READING_PAGE = '/settings/reading';

export const ACCOUNT_PAGE = '/settings/account';

// The Account page with its password form open (account-ledger.tsx reads it, then cleans the address).
export const CHANGE_PASSWORD_HREF = `${ACCOUNT_PAGE}?open=password` as const;

// The Account page with its email form open.
export const CHANGE_EMAIL_HREF = `${ACCOUNT_PAGE}?open=email` as const;

// The Account page at its last row. It opens nothing: the reader presses the button there.
export const DELETE_ACCOUNT_HREF = `${ACCOUNT_PAGE}?open=delete` as const;

// Where a new reader picks their first feeds.
export const WELCOME_PAGE = '/welcome';

// Settings' home or one of its pages (not a path that only starts with the same letters).
export function isSettingsPath(pathname: string): boolean {
    return isAtOrUnder(pathname, SETTINGS_HOME);
}

// Discover, or an article read there.
export function isDiscoverPath(pathname: string): boolean {
    return isAtOrUnder(pathname, DISCOVER_PAGE);
}

// A page only a signed-in visitor can open; `path` may carry a query or hash.
export function isSignedInOnlyPath(path: string): boolean {
    const [pathname = ''] = path.split(/[?#]/);

    return isSettingsPath(pathname) || isDiscoverPath(pathname) || pathname === WELCOME_PAGE;
}

// Uncategorized's slug is UNCATEGORIZED.
export function readerCategoryHref(slug: string): Route {
    return `/category/${slug}` as Route;
}

export function readerFeedHref(slug: string): Route {
    return `/feed/${slug}` as Route;
}

// The reader's list page for a scope.
export function readerListHref(scope: ItemScope): Route {
    return (scope.kind === 'all' ? READER_HOME : `/${scope.kind}/${scope.slug}`) as Route;
}

// One article, read inside its list (the neighbours come from the scope in the address), named by its short id.
export function readerArticleHref(scope: ItemScope, shortId: string): Route {
    return `${readerListHref(scope)}/${shortId}` as Route;
}

// Discover at one category, taking the focus there even when the reader is on Discover already (a # alone wouldn't).
export function discoverCategoryHref(id: string): Route {
    return `${DISCOVER_PAGE}?category=${id}` as Route;
}

// Discover at one feed's card, its Follow focused (arrive-at.tsx reads it, then cleans the address).
export function discoverFeedHref(slug: string): Route {
    return `${DISCOVER_PAGE}?feed=${slug}` as Route;
}

// A catalogue feed's article, read on Discover: the reader may not follow the feed yet.
export function discoverArticleHref(feedSlug: string, shortId: string): Route {
    return `${DISCOVER_PAGE}/${feedSlug}/${shortId}` as Route;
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

// Sign In for a reader whose session has ended: it says so (headings.ts).
export function sessionEndedHref(next: string): Route {
    return `/sign-in?next=${encodeURIComponent(next)}&ended=1`;
}

// `next` is where to come back to once signed in; safeNextPath checks it on arrival.
export function signInHref(next?: string): Route {
    return next ? `/sign-in?next=${encodeURIComponent(next)}` : '/sign-in';
}

function isAtOrUnder(pathname: string, page: string): boolean {
    return pathname === page || pathname.startsWith(`${page}/`);
}
