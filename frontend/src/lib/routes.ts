// The paths code compares, redirects to or builds from an id. Plain links write their path inline.

export const READER_HOME = '/user';

export const SETTINGS_HOME = `${READER_HOME}/settings`;

export const SUBSCRIPTIONS_PAGE = `${SETTINGS_HOME}/subscriptions`;

export function readerCategoryHref(categoryId: string): string {
    return `${READER_HOME}/c/${categoryId}`;
}

export function readerFeedHref(feedId: string): string {
    return `${READER_HOME}/f/${feedId}`;
}

export function guestCategoryHref(categoryId: string): string {
    return `/guest/c/${categoryId}`;
}

// `next` is where to come back to once signed in; safeNextPath checks it on arrival.
export function signInHref(next?: string): string {
    return next ? `/sign-in?next=${encodeURIComponent(next)}` : '/sign-in';
}
