// Which layout a page shows: its own, else its parent's (feed -> category or Uncategorized -> All items).

import { UNCATEGORIZED, type PageLayout } from '@frontpage/shared';
import { UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import type { ItemScope } from '@/features/items/items-query';

export interface LayoutSources {
    allItems: PageLayout;
    uncategorized: PageLayout | null;
    categories: readonly { id: string; name: string; layout: PageLayout | null }[];
    feeds: readonly { feedId: string; title: string; categoryId: string | null; layout: PageLayout | null }[];
}

export interface ResolvedLayout {
    // What the page shows.
    layout: PageLayout;
    // What this page saved; null when it uses its parent's.
    own: PageLayout | null;
    // What "Same as …" points to; null on All items.
    parent: { name: string; layout: PageLayout } | null;
}

export const ALL_ITEMS_NAME = 'All items';

export function resolveLayout(scope: ItemScope, sources: LayoutSources): ResolvedLayout {
    const root = { name: ALL_ITEMS_NAME, layout: sources.allItems };

    if (scope.kind === 'all')
        return { layout: sources.allItems, own: sources.allItems, parent: null };

    if (scope.kind === 'category')
        return inherit(categoryLayout(scope.id, sources)?.layout ?? null, root);

    const feed = sources.feeds.find((entry) => entry.feedId === scope.id);

    if (!feed)
        return inherit(null, root);

    const category = feed.categoryId === null ? { name: UNCATEGORIZED_NAME, layout: sources.uncategorized } : categoryLayout(feed.categoryId, sources);
    const parent = category ? { name: category.name, layout: category.layout ?? sources.allItems } : root;

    return { layout: feed.layout ?? parent.layout, own: feed.layout, parent };
}

// The category's name and own layout; Uncategorized is no category row, and an unknown id is undefined.
function categoryLayout(id: string, sources: LayoutSources): { name: string; layout: PageLayout | null } | undefined {
    if (id === UNCATEGORIZED)
        return { name: UNCATEGORIZED_NAME, layout: sources.uncategorized };

    return sources.categories.find((entry) => entry.id === id);
}

// A page under All items with this own layout (null: none).
function inherit(own: PageLayout | null, root: { name: string; layout: PageLayout }): ResolvedLayout {
    return { layout: own ?? root.layout, own, parent: root };
}

const LAYOUT_NAMES = { list: 'List', media: 'Media', cards: 'Cards' } as const satisfies Record<PageLayout, string>;

export function layoutName(layout: PageLayout): 'List' | 'Media' | 'Cards' {
    return LAYOUT_NAMES[layout];
}

// "All items" -> "All items'", "Design" -> "Design's".
export function possessive(name: string): string {
    return name.endsWith('s') ? `${name}'` : `${name}'s`;
}
