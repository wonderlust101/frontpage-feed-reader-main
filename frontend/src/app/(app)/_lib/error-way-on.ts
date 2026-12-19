// Where a reader page's error points, one level up from the page that failed: an article to its list, a list or the
// Settings home to All items, a Settings section to Settings. All items itself has none; Try again stands alone.

import type { Route } from 'next';
import type { ItemScope } from '@/features/items/items-query';
import { READER_HOME, SETTINGS_HOME } from '@/lib/routes';

// A list's name comes from the browser's cached lists, so the page gets its scope and names it.
export type ErrorWayOn = { kind: 'page'; href: Route; label: string } | { kind: 'list'; scope: ItemScope } | null;

const ALL_ITEMS = { kind: 'page', href: READER_HOME, label: 'Go to All items' } as const;

export function errorWayOn(pathname: string): ErrorWayOn {
    // '/c/abc/a/123' → ['c', 'abc', 'a', '123']; '/feed/a/123' → ['a', '123'] (All items' own address is dropped).
    const [first, ...rest] = pathname.split('/').filter(Boolean);
    const path = first === 'feed' ? rest : first ? [first, ...rest] : [];

    if (path.length === 0)
        return null;

    if (path[0] === 'settings')
        return path.length === 1 ? ALL_ITEMS : { kind: 'page', href: SETTINGS_HOME, label: 'Go to Settings' };

    const [list, id, article] = path;

    if (list === 'a')
        return { kind: 'list', scope: { kind: 'all' } };

    if (article === 'a' && id && (list === 'c' || list === 'f'))
        return { kind: 'list', scope: { kind: list === 'c' ? 'category' : 'feed', id } };

    return ALL_ITEMS;
}
