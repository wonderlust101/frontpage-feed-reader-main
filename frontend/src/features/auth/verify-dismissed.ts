// The home's verify-email reminder, dismissed per device: the cookie holds the id of the reader who dismissed it, so another
// account in this browser still sees its own. The server reads it, so the home's first paint is right.

export const VERIFY_DISMISSED_COOKIE = 'frontpage-verify-dismissed';

const A_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

// `value` as next/headers gives it: already decoded, so it must not be decoded again.
export function parseVerifyDismissed(value: string | undefined, userId: string): boolean {
    return value === userId;
}

export function verifyDismissedCookie(userId: string, maxAge = A_YEAR_IN_SECONDS): string {
    return `${cookiePair(userId)}; path=/; max-age=${maxAge}; samesite=lax`;
}

// The browser's own answer, which a page cached before Dismiss can't know; false on the server.
export function isVerifyDismissedInBrowser(userId: string): boolean {
    return typeof document !== 'undefined' && document.cookie.split('; ').includes(cookiePair(userId));
}

// Another reader's dismissal stays.
export function forgetVerifyDismissed(userId: string): void {
    if (isVerifyDismissedInBrowser(userId))
        document.cookie = verifyDismissedCookie(userId, 0);
}

function cookiePair(userId: string): string {
    return `${VERIFY_DISMISSED_COOKIE}=${encodeURIComponent(userId)}`;
}
