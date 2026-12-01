// The sidebar's ⇅ sort, as plain data. Your order is the reader's own (set with Reorder › or a drag); Most unread and
// A–Z are views of it that never change it. Pinned rows keep their place whatever the sort. Feeds inside a category
// have no order of their own, so they read A–Z unless the sort is Most unread.
//
// The choice is kept per device in a cookie, which the layout reads, so the server draws the list in the right order
// and nothing jumps after load.
// shortcut: per device, not synced; move it to user_preferences when FRR-48 syncs reading settings.

export type SidebarSort = 'yours' | 'unread' | 'name';

export const SIDEBAR_SORTS: { sort: SidebarSort; label: string }[] = [
    { sort: 'yours', label: 'Your order' },
    { sort: 'unread', label: 'Most unread' },
    { sort: 'name', label: 'A–Z' },
];

// Why the categories can't be moved by hand right now, as a reader would say it.
export const SORTED_BY: Record<Exclude<SidebarSort, 'yours'>, string> = { unread: 'Sorted by Most unread', name: 'Sorted A–Z' };

export const SIDEBAR_SORT_COOKIE = 'frontpage-sidebar-sort';

const A_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

const NAMES = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

// Anything but a known sort (a missing cookie, an edited one) is Your order.
export function parseSidebarSort(value: string | undefined): SidebarSort {
    return SIDEBAR_SORTS.some((entry) => entry.sort === value) ? (value as SidebarSort) : 'yours';
}

export function sidebarSortCookie(sort: SidebarSort): string {
    return `${SIDEBAR_SORT_COOKIE}=${sort}; path=/; max-age=${A_YEAR_IN_SECONDS}; samesite=lax`;
}

// Rows in the sort's order; Your order leaves them as given. Ties keep their given order.
export function sortedRows<T extends { name: string; unread: number }>(rows: T[], sort: SidebarSort): T[] {
    if (sort === 'yours')
        return rows;

    return rows.toSorted((a, b) => (sort === 'unread' ? b.unread - a.unread : 0) || NAMES.compare(a.name, b.name));
}

// A category's feeds: A–Z, or most unread first.
export function sortedFeeds<T extends { name: string; unread: number }>(feeds: T[], sort: SidebarSort): T[] {
    return sortedRows(feeds, sort === 'unread' ? 'unread' : 'name');
}
