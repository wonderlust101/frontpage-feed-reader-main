// Where Settings' "Back to …" goes: the reader page open before Settings (at its new address if renamed since), named,
// with its category's colour. A list that has gone since (deleted, unsubscribed) falls back to All Items.

import { UNCATEGORIZED } from '@frontpage/shared';
import type { Route } from 'next';
import { createContext } from 'react';
import { fieldOrNone } from '@/features/categories/fields';
import { UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import type { ItemScope } from '@/features/items/items-query';
import { HOME_NAME } from '@/lib/home-name';
import { DISCOVER_PAGE, isDiscoverPath, READER_HOME, readerArticleHref, readerListHref } from '@/lib/routes';
import { articleFromPath, resolvePathScope, scopeFromPath } from './page-scope';

export interface BackTarget {
    href: Route;
    // The page's name as the link says it: "Back to {label}".
    label: string;
    // The category's field for the link's dot; null for All Items, Discover and Uncategorized, which have no field.
    color: string | null;
}

export interface BackLists {
    categories: readonly { id: string; slug: string; name: string; color: string | null }[];
    feeds: readonly { feedId: string; slug: string; title: string; categoryId: string | null }[];
    // An article's title as the reader last saw it, if it is still at hand.
    articleTitle?: (scope: ItemScope, shortId: string) => string | undefined;
}

const ALL_ITEMS: BackTarget = { href: READER_HOME, label: HOME_NAME, color: null };

const DISCOVER: BackTarget = { href: DISCOVER_PAGE, label: 'Discover', color: null };

// Settings' way back as the shell has it, for the pages inside (the phone bar on Settings' home).
export const SettingsBackContext = createContext<BackTarget>(ALL_ITEMS);

// `remembered`: the list as the shell last resolved it, which finds it by id once a rename has changed its slug.
export function backTarget(path: string, lists: BackLists, remembered: ItemScope | null = null): BackTarget {
    // An article's title there is in its page's own cache.
    if (isDiscoverPath(path))
        return articleFromPath(path) ? { href: path as Route, label: 'the article', color: null } : DISCOVER;

    const pathScope = scopeFromPath(path);
    // Only for the address it was resolved from, so an older page's list is never borrowed.
    const isRemembered = remembered?.kind !== 'all' && pathScope?.kind === remembered?.kind && pathScope !== null && 'slug' in pathScope && pathScope.slug === remembered?.slug;
    const scope = pathScope && (resolvePathScope(pathScope, lists) ?? (isRemembered ? currentScope(remembered, lists) : null));
    const list = scope && (scope.kind === 'all' ? { label: HOME_NAME, color: null } : listOf(scope.kind, scope.id, lists));

    if (!scope || !list)
        return ALL_ITEMS;

    const shortId = articleFromPath(path);
    const href = shortId ? readerArticleHref(scope, shortId) : readerListHref(scope);

    return shortId ? { href, label: lists.articleTitle?.(scope, shortId) || 'the article', color: list.color } : { href, ...list };
}

// The remembered list at its slug now; null when the reader no longer has it.
function currentScope(scope: ItemScope, { categories, feeds }: BackLists): ItemScope | null {
    if (scope.kind === 'all')
        return scope;

    const slug = scope.kind === 'category' ? categories.find((entry) => entry.id === scope.id)?.slug : feeds.find((entry) => entry.feedId === scope.id)?.slug;

    return slug === undefined ? null : { ...scope, slug };
}

// The list's name and dot, or undefined when the reader no longer has it.
function listOf(kind: 'category' | 'feed', id: string, { categories, feeds }: BackLists): { label: string; color: string | null } | undefined {
    if (kind === 'category') {
        if (id === UNCATEGORIZED)
            return { label: UNCATEGORIZED_NAME, color: null };

        const category = categories.find((entry) => entry.id === id);

        return category && { label: category.name, color: fieldOrNone(category.color).color };
    }

    const feed = feeds.find((entry) => entry.feedId === id);
    const category = feed?.categoryId ? categories.find((entry) => entry.id === feed.categoryId) : undefined;

    return feed && { label: feed.title, color: category ? fieldOrNone(category.color).color : null };
}
