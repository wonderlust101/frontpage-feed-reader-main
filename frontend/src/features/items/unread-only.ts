// The lists' "Unread" filter, kept per device in a cookie the server reads, so a list's first page is drawn filtered
// with no flash. Per device on purpose: how you browse stays on the device, how pages look follows the account.

export const UNREAD_ONLY_COOKIE = 'frontpage-unread-only';

const A_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

export function parseUnreadOnly(value: string | undefined): boolean {
    return value === '1';
}

export function unreadOnlyCookie(isOn: boolean): string {
    return `${UNREAD_ONLY_COOKIE}=${isOn ? '1' : '0'}; path=/; max-age=${A_YEAR_IN_SECONDS}; samesite=lax`;
}

// The browser's own value, which a page cached before a change can't know; undefined on the server.
export function readUnreadOnlyCookie(): boolean | undefined {
    if (typeof document === 'undefined')
        return undefined;

    const entry = document.cookie.split('; ').find((part) => part.startsWith(`${UNREAD_ONLY_COOKIE}=`));

    return parseUnreadOnly(entry?.slice(UNREAD_ONLY_COOKIE.length + 1));
}
