// The home's verify-email reminder, dismissed per device: the cookie holds the id of the reader who dismissed it, so another
// account in this browser still sees its own. The server reads it, so the home's first paint is right.

import { readBrowserCookie, siteCookie } from '@/lib/browser-cookie';

export const VERIFY_DISMISSED_COOKIE = 'frontpage-verify-dismissed';

// `value` as next/headers gives it: already decoded, so it must not be decoded again.
export function parseVerifyDismissed(value: string | undefined, userId: string): boolean {
    return value === userId;
}

export function verifyDismissedCookie(userId: string, maxAge?: number): string {
    return siteCookie(VERIFY_DISMISSED_COOKIE, encodeURIComponent(userId), maxAge);
}

// The browser's own answer, which a page cached before Dismiss can't know; false on the server.
export function isVerifyDismissedInBrowser(userId: string): boolean {
    return readBrowserCookie(VERIFY_DISMISSED_COOKIE) === encodeURIComponent(userId);
}

// Another reader's dismissal stays.
export function forgetVerifyDismissed(userId: string): void {
    if (isVerifyDismissedInBrowser(userId))
        document.cookie = verifyDismissedCookie(userId, 0);
}
