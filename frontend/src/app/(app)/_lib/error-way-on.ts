// Where a reader page's error points, one level up from the page that failed: an article to its list, a list or the
// Settings home to All Items, a Settings section to Settings. All Items itself has none; Try again stands alone.

import type { Route } from 'next';
import type { ArtKind } from '@/components/feedback/state-art';
import { HOME_NAME } from '@/lib/home-name';
import { DISCOVER_PAGE, isDiscoverPath, READER_HOME, SETTINGS_HOME } from '@/lib/routes';
import { articleFromPath, scopeFromPath } from './page-scope';

// A list's name comes from the browser's cached lists, so the page gets its address and kind and names it.
export type ErrorWayOn = { kind: 'page'; href: Route; label: string } | { kind: 'list'; href: Route; list: 'all' | 'category' | 'feed' } | null;

const ALL_ITEMS = { kind: 'page', href: READER_HOME, label: `Go to ${HOME_NAME}` } as const;

// What the page that failed would have shown.
export function errorKind(address: string): ArtKind {
    const pathname = trimmed(address);
    const scope = scopeFromPath(pathname);

    if (articleFromPath(pathname))
        return 'article';

    return !scope || scope.kind === 'all' ? 'page' : scope.kind;
}

export function errorWayOn(address: string): ErrorWayOn {
    const pathname = trimmed(address);
    const parts = pathname.split('/').filter(Boolean);

    if (parts[0] === 'settings')
        return parts.length === 1 ? ALL_ITEMS : { kind: 'page', href: SETTINGS_HOME, label: 'Go to Settings' };

    if (isDiscoverPath(pathname) && articleFromPath(pathname))
        return { kind: 'page', href: DISCOVER_PAGE, label: 'Go to Discover' };

    const scope = scopeFromPath(pathname);

    // An article goes back to its list: its address without the article's part.
    if (scope && articleFromPath(pathname))
        return { kind: 'list', href: pathname.slice(0, pathname.lastIndexOf('/')) as Route, list: scope.kind };

    return parts.length === 0 || scope?.kind === 'all' ? null : ALL_ITEMS;
}

// A trailing slash reads the same.
function trimmed(address: string): string {
    return address.replace(/\/+$/, '');
}
