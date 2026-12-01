// The sidebar's ⇅ sort, as plain data. Your order is the reader's own (set with a drag, Alt+↑/↓ or Reorder ›); the
// others are views of it that never change it, each with its reverse. Pinned rows keep their place whatever the sort.
// Feeds inside a category have no order of their own, so they follow the sort, and read A–Z under Your order.
//
// The choice is kept per device in a cookie, which the layout reads, so the server draws the list in the right order
// and nothing jumps after load.
// shortcut: per device, not synced; move it to user_preferences when FRR-48 syncs reading settings.

export type SidebarSort = 'yours' | 'unread' | 'fewest' | 'name' | 'name-desc';

// In the menu's groups: Your order, then each other sort beside its reverse.
export const SIDEBAR_SORTS: { sort: SidebarSort; label: string }[][] = [
    [{ sort: 'yours', label: 'Your order' }],
    [
        { sort: 'unread', label: 'Most unread' },
        { sort: 'fewest', label: 'Fewest unread' },
    ],
    [
        { sort: 'name', label: 'A–Z' },
        { sort: 'name-desc', label: 'Z–A' },
    ],
];

// Why the categories can't be moved by hand right now, as a reader would say it.
export const SORTED_BY: Record<Exclude<SidebarSort, 'yours'>, string> = {
    unread: 'Sorted by most unread',
    fewest: 'Sorted by fewest unread',
    name: 'Sorted A–Z',
    'name-desc': 'Sorted Z–A',
};

export const SIDEBAR_SORT_COOKIE = 'frontpage-sidebar-sort';

const A_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

const NAMES = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

// Anything but a known sort (a missing cookie, an edited one) is Your order.
export function parseSidebarSort(value: string | undefined): SidebarSort {
    return SIDEBAR_SORTS.flat().some((entry) => entry.sort === value) ? (value as SidebarSort) : 'yours';
}

export function sidebarSortCookie(sort: SidebarSort): string {
    return `${SIDEBAR_SORT_COOKIE}=${sort}; path=/; max-age=${A_YEAR_IN_SECONDS}; samesite=lax`;
}

// Rows in the sort's order; Your order leaves them as given. Equal counts read A–Z.
export function sortedRows<T extends { name: string; unread: number }>(rows: T[], sort: SidebarSort): T[] {
    if (sort === 'yours')
        return rows;

    return rows.toSorted((a, b) => {
        const byName = NAMES.compare(a.name, b.name);

        if (sort === 'name')
            return byName;

        if (sort === 'name-desc')
            return -byName;

        return (sort === 'unread' ? b.unread - a.unread : a.unread - b.unread) || byName;
    });
}

// A category's feeds, in the sort's order, or A–Z under Your order.
export function sortedFeeds<T extends { name: string; unread: number }>(feeds: T[], sort: SidebarSort): T[] {
    return sortedRows(feeds, sort === 'yours' ? 'name' : sort);
}
