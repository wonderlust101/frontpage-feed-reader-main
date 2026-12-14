// Where Settings' "Back to …" goes: the reader page open before Settings, named, with its category's colour. A list
// that has gone since (deleted, unsubscribed) falls back to All items, as does no earlier page.

import { UNCATEGORIZED } from '@frontpage/shared';
import type { Route } from 'next';
import { fieldOrNone } from '@/features/categories/fields';
import { UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import { READER_HOME } from '@/lib/routes';
import { scopeFromPath } from './page-scope';
import { ALL_ITEMS_NAME } from './resolve-layout';

export interface BackTarget {
    href: Route;
    // The page's name as the link says it: "Back to {label}".
    label: string;
    // The category's field for the link's dot; null for All items and Uncategorized, which have no field.
    color: string | null;
}

interface BackLists {
    categories: readonly { id: string; name: string; color: string | null }[];
    feeds: readonly { feedId: string; title: string; categoryId: string | null }[];
}

const ALL_ITEMS: BackTarget = { href: READER_HOME, label: ALL_ITEMS_NAME, color: null };

const ARTICLE_PATH = /\/a\/[^/]+$/;

export function backTarget(path: string, lists: BackLists): BackTarget {
    const scope = scopeFromPath(path);
    const list = scope && (scope.kind === 'all' ? { label: ALL_ITEMS_NAME, color: null } : listOf(scope.kind, scope.id, lists));

    if (!list)
        return ALL_ITEMS;

    // A path from usePathname, checked against the reader's lists above, so it is one of the reader's own pages.
    const href = path as Route;

    return ARTICLE_PATH.test(path) ? { href, label: 'article', color: list.color } : { href, ...list };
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
