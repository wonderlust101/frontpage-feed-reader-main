// An article list's API path. Apart from the list's query so the server can build it too: the query's module is
// browser-only.

import type { ItemScope } from './items-query';

export function itemListPath(scope: ItemScope, cursor: string | null, unreadOnly = false): string {
    const params = [
        scope.kind === 'all' ? null : `${scope.kind}=${encodeURIComponent(scope.id)}`,
        unreadOnly ? 'unread=true' : null,
        cursor === null ? null : `cursor=${encodeURIComponent(cursor)}`,
    ].filter(Boolean);

    return params.length > 0 ? `/api/items?${params.join('&')}` : '/api/items';
}

// One article's API path, with the list it is read in so the API can give its neighbours.
export function itemPath(scope: ItemScope, itemId: string): string {
    return `/api/items/${encodeURIComponent(itemId)}${scope.kind === 'all' ? '' : `?${scope.kind}=${encodeURIComponent(scope.id)}`}`;
}
