// The reader's lists in the query cache. Here, not in a feature: pins and mark-all-read change both, and a feature never
// imports another.

export const CATEGORIES_KEY = ['categories'] as const;

export const SUBSCRIPTIONS_KEY = ['subscriptions'] as const;

export const PREFERENCES_KEY = ['preferences'] as const;

// Where the reader is signed in. Only while Settings › Account shows it.
export const DEVICES_KEY = ['devices'] as const;

// Who is signed in, so a saved name shows everywhere at once. Never requested: it starts from the server's session read.
// By id: signing in to another account in another tab must not leave the first one's name over the second's changes.
export function sessionUserKey(userId: string) {
    return ['session-user', userId] as const;
}

// Every article list (one entry per scope under this prefix) and the item totals.
export const ITEMS_KEY = ['items'] as const;

export const ITEM_COUNTS_KEY = ['item-counts'] as const;

// Every article read in the reader (one entry per scope and article), apart from the lists so list-shaped code never
// meets an article. Reloaded with them (reloadList), so renames and unsubscribes reach cached articles.
export const ITEM_KEY = ['item'] as const;

// What an article list shows: everything, one category (Uncategorized is the id and slug UNCATEGORIZED) or one feed.
// `id` names it everywhere inside the app (keys, storage, requests); `slug` only in its address.
export type ItemScope = { kind: 'all' } | { kind: 'category'; id: string; slug: string } | { kind: 'feed'; id: string; slug: string };

// A scope as keys, storage and requests name it, without its address. Every ItemScope is one.
export type ScopeIds = { kind: 'all' } | { kind: 'category' | 'feed'; id: string };

// The filtered list is its own entry under the full list's key, so a prefix match (mark all, say) reaches both.
export function itemsKey(scope: ScopeIds, unreadOnly = false) {
    const key = scope.kind === 'all' ? [...ITEMS_KEY, 'all'] : [...ITEMS_KEY, scope.kind, scope.id];

    return unreadOnly ? [...key, 'unread'] : key;
}

export function isUnreadOnlyKey(key: readonly unknown[]): boolean {
    return key.at(-1) === 'unread';
}

export const NEW_ITEMS_KEY = ['new-items'] as const;

// A later read of a list's first page, to tell what the list is missing. Apart from the lists, so what walks them never
// meets it: mark all would take its newer `asOf`, and mark read articles no one has seen. One per total of articles.
export function newItemsKey(scope: ScopeIds, unreadOnly: boolean, itemTotal: number) {
    return [...NEW_ITEMS_KEY, itemsKey(scope, unreadOnly), itemTotal] as const;
}

export function itemKey(scope: ScopeIds, shortId: string) {
    return [...ITEM_KEY, scope.kind, scope.kind === 'all' ? null : scope.id, shortId] as const;
}

export type ListKey =
    | typeof CATEGORIES_KEY
    | typeof SUBSCRIPTIONS_KEY
    | typeof PREFERENCES_KEY
    | typeof ITEMS_KEY
    | typeof DEVICES_KEY;

// What a write holds back reads of (useListWrite), made once: a new list each render would make a new write function too.
export const CATEGORIES_ONLY = [CATEGORIES_KEY] as const;

export const SUBSCRIPTIONS_ONLY = [SUBSCRIPTIONS_KEY] as const;

export const PREFERENCES_ONLY = [PREFERENCES_KEY] as const;

export const DEVICES_ONLY = [DEVICES_KEY] as const;

export const BOTH_LISTS = [CATEGORIES_KEY, SUBSCRIPTIONS_KEY] as const;
