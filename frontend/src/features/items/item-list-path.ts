// An article list's API path. Apart from the list's query so the server can build it too: the query's module is
// browser-only.

import type { ScopeIds } from './items-query';

export function itemListPath(scope: ScopeIds, cursor: string | null, unreadOnly = false, limit?: number, since?: string): string {
    const params = [
        scope.kind === 'all' ? null : `${scope.kind}=${encodeURIComponent(scope.id)}`,
        unreadOnly ? 'unread=true' : null,
        cursor === null ? null : `cursor=${encodeURIComponent(cursor)}`,
        limit === undefined ? null : `limit=${limit}`,
        since === undefined ? null : `since=${encodeURIComponent(since)}`,
    ].filter(Boolean);

    return params.length > 0 ? `/api/items?${params.join('&')}` : '/api/items';
}

// One article's API path, with the list it is read in so the API can give its neighbours.
export function itemPath(scope: ScopeIds, shortId: string): string {
    return `/api/items/${encodeURIComponent(shortId)}${scope.kind === 'all' ? '' : `?${scope.kind}=${encodeURIComponent(scope.id)}`}`;
}
