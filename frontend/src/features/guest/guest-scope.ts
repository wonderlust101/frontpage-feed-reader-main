// A guest list's scope: its short key ('all', 'c/<slug>', 'f/<uuid>'), its API paths, and its checks (a value from a URL,
// a cookie or localStorage is a catalogue slug or a UUID before it is used). Shared by the server and the browser.

import { CATALOGUE } from '@frontpage/shared/catalogue';
import type { ItemScope } from '@/lib/query/keys';

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CATEGORY_IDS = new Set(CATALOGUE.map((category) => category.id));

export type ScopeKey = 'all' | `c/${string}` | `f/${string}`;

export function isGuestScope(scope: ItemScope): boolean {
    if (scope.kind === 'all')
        return true;

    return scope.kind === 'category' ? CATEGORY_IDS.has(scope.id) : UUID_PATTERN.test(scope.id);
}

export function scopeKey(scope: ItemScope): ScopeKey {
    if (scope.kind === 'all')
        return 'all';

    return scope.kind === 'category' ? `c/${scope.id}` : `f/${scope.id}`;
}

// null for anything that isn't a key scopeKey writes for a catalogue category or a UUID.
export function parseScopeKey(key: string): ItemScope | null {
    const id = key.slice(2);
    const scope: ItemScope | null = key === 'all' ? { kind: 'all' } : key.startsWith('c/') ? { kind: 'category', id } : key.startsWith('f/') ? { kind: 'feed', id } : null;

    return scope && isGuestScope(scope) ? scope : null;
}

export function guestItemListPath(scope: ItemScope, cursor: string | null): string {
    const params = [scope.kind === 'all' ? null : `${scope.kind}=${encodeURIComponent(scope.id)}`, cursor === null ? null : `cursor=${encodeURIComponent(cursor)}`].filter(Boolean);

    return params.length > 0 ? `/api/guest/items?${params.join('&')}` : '/api/guest/items';
}

// One article's path, with the list it is read in so the API can give its neighbours.
export function guestItemPath(scope: ItemScope, itemId: string): string {
    return `/api/guest/items/${encodeURIComponent(itemId)}${scope.kind === 'all' ? '' : `?${scope.kind}=${encodeURIComponent(scope.id)}`}`;
}
