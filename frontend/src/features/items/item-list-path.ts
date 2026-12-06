// An article list's API path. Apart from the list's query so the server can build it too: the query's module is
// browser-only.

import type { ItemScope } from './items-query';

export function itemListPath(scope: ItemScope, cursor: string | null): string {
    const params = [scope.kind === 'all' ? null : `${scope.kind}=${encodeURIComponent(scope.id)}`, cursor === null ? null : `cursor=${encodeURIComponent(cursor)}`].filter(Boolean);

    return params.length > 0 ? `/api/items?${params.join('&')}` : '/api/items';
}
