// The lists' "Unread" filter, kept per device in a cookie the server reads, so a list's first page is drawn filtered
// with no flash. Per device on purpose: how you browse stays on the device, how pages look follows the account.

import { readBrowserCookie, siteCookie } from '@/lib/browser-cookie';

export const UNREAD_ONLY_COOKIE = 'frontpage-unread-only';

export function parseUnreadOnly(value: string | undefined): boolean {
    return value === '1';
}

export function unreadOnlyCookie(isOn: boolean): string {
    return siteCookie(UNREAD_ONLY_COOKIE, isOn ? '1' : '0');
}

// The browser's own value, which a page cached before a change can't know; undefined on the server.
export function readUnreadOnlyCookie(): boolean | undefined {
    return typeof document === 'undefined' ? undefined : parseUnreadOnly(readBrowserCookie(UNREAD_ONLY_COOKIE));
}
