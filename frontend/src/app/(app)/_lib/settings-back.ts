// Where Settings' "Back to …" goes: the reader page open before Settings, named, with its category's colour (an article
// by its title). A list that has gone since (deleted, unsubscribed) falls back to All items, as does no earlier page.

import { UNCATEGORIZED } from '@frontpage/shared';
import type { Route } from 'next';
import { createContext } from 'react';
import { fieldOrNone } from '@/features/categories/fields';
import { UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import type { ItemScope } from '@/features/items/items-query';
import { READER_HOME } from '@/lib/routes';
import { articleFromPath, resolvePathScope, scopeFromPath } from './page-scope';
import { ALL_ITEMS_NAME } from './resolve-layout';

export interface BackTarget {
    href: Route;
    // The page's name as the link says it: "Back to {label}".
    label: string;
    // The category's field for the link's dot; null for All items and Uncategorized, which have no field.
    color: string | null;
}

interface BackLists {
    categories: readonly { id: string; slug: string; name: string; color: string | null }[];
    feeds: readonly { feedId: string; slug: string; title: string; categoryId: string | null }[];
    // An article's title as the reader last saw it, if it is still at hand.
    articleTitle?: (scope: ItemScope, shortId: string) => string | undefined;
}

const ALL_ITEMS: BackTarget = { href: READER_HOME, label: ALL_ITEMS_NAME, color: null };

// Settings' way back as the shell has it, for the pages inside (the phone bar on Settings' home).
export const SettingsBackContext = createContext<BackTarget>(ALL_ITEMS);

export function backTarget(path: string, lists: BackLists): BackTarget {
    const pathScope = scopeFromPath(path);
    const scope = pathScope && resolvePathScope(pathScope, lists);
    const list = scope && (scope.kind === 'all' ? { label: ALL_ITEMS_NAME, color: null } : listOf(scope.kind, scope.id, lists));

    if (!scope || !list)
        return ALL_ITEMS;

    // A path from usePathname, checked against the reader's lists above, so it is one of the reader's own pages.
    const href = path as Route;

    const shortId = articleFromPath(path);

    return shortId ? { href, label: lists.articleTitle?.(scope, shortId) || 'the article', color: list.color } : { href, ...list };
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
