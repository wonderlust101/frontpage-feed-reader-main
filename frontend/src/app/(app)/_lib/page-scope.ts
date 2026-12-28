// The article list a reader path belongs to (a list page's own, or the list an open article is read in, as in
// /category/design/x7Kp2mQa), named by its slug until the shell's lists turn it into an id. null off the lists.

import { UNCATEGORIZED } from '@frontpage/shared';
import type { ItemScope } from '@/features/items/items-query';

// A list as its address names it.
export type PathScope = { kind: 'all' } | { kind: 'category' | 'feed'; slug: string };

interface ScopeLookups {
    categories: readonly { id: string; slug: string }[];
    feeds: readonly { feedId: string; slug: string }[];
}

// /all, /category/<slug> or /feed/<slug>, and an article as one more part.
const LIST_PATH = /^\/(?:all|(category|feed)\/([^/]+))(?:\/([^/]+))?$/;

// An article read on Discover, under its feed: in none of the reader's lists.
const DISCOVER_ARTICLE_PATH = /^\/discover\/[^/]+\/([^/]+)$/;

export function scopeFromPath(pathname: string): PathScope | null {
    const match = LIST_PATH.exec(pathname);

    if (!match)
        return null;

    const [, kind, slug] = match;

    return kind && slug ? { kind: kind === 'category' ? 'category' : 'feed', slug } : { kind: 'all' };
}

// The open article's short id, or null on a list page and off the lists.
export function articleFromPath(pathname: string): string | null {
    return LIST_PATH.exec(pathname)?.[3] ?? DISCOVER_ARTICLE_PATH.exec(pathname)?.[1] ?? null;
}

// The list as the app names it inside, by id; null when the reader (or the catalogue) has no list with that slug.
export function resolvePathScope(scope: PathScope, { categories, feeds }: ScopeLookups): ItemScope | null {
    if (scope.kind === 'all')
        return scope;

    if (scope.kind === 'feed') {
        const feed = feeds.find((entry) => entry.slug === scope.slug);

        return feed ? { kind: 'feed', id: feed.feedId, slug: feed.slug } : null;
    }

    const category = scope.slug === UNCATEGORIZED ? { id: UNCATEGORIZED } : categories.find((entry) => entry.slug === scope.slug);

    return category ? { kind: 'category', id: category.id, slug: scope.slug } : null;
}
