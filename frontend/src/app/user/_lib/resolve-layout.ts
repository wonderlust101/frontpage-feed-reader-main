// Which layout a page shows: its own, else its parent's (feed -> category or Uncategorized -> All items).

import { PAGE_LAYOUTS, UNCATEGORIZED, type CategoryListResponse, type PageLayout, type PreferencesResponse, type SubscriptionListResponse } from '@frontpage/shared';
import type { QueryClient } from '@tanstack/react-query';
import type { IconName } from '@/components/ui/icon';
import { categoriesQuery } from '@/features/categories/categories-query';
import { UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import type { ItemScope } from '@/features/items/items-query';
import { preferencesQuery } from '@/features/preferences/preferences-query';
import { subscriptionsQuery } from '@/features/subscriptions/subscriptions-query';

export interface LayoutSources {
    allItems: PageLayout;
    uncategorized: PageLayout | null;
    categories: readonly { id: string; name: string; layout: PageLayout | null }[];
    feeds: readonly { feedId: string; title: string; categoryId: string | null; layout: PageLayout | null }[];
}

// The reader's lists as the query cache holds them; one not read yet is missing.
interface CachedLists { categories?: CategoryListResponse; subscriptions?: SubscriptionListResponse; preferences?: PreferencesResponse }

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

    const feed = feedSource(scope.id, sources);

    if (!feed)
        return inherit(null, root);

    const category = feed.categoryId === null ? { name: UNCATEGORIZED_NAME, layout: sources.uncategorized } : categoryLayout(feed.categoryId, sources);
    const parent = category ? { name: category.name, layout: category.layout ?? sources.allItems } : root;

    return { layout: feed.layout ?? parent.layout, own: feed.layout, parent };
}

type FeedSource = LayoutSources['feeds'][number];

// Each feed list indexed by feed id once, so Settings' 2000 rows resolve their layouts in one pass, not 2000 scans.
const FEED_INDEX = new WeakMap<LayoutSources['feeds'], Map<string, FeedSource>>();

function feedSource(feedId: string, sources: LayoutSources): FeedSource | undefined {
    let index = FEED_INDEX.get(sources.feeds);

    if (!index) {
        index = new Map(sources.feeds.map((entry) => [entry.feedId, entry]));
        FEED_INDEX.set(sources.feeds, index);
    }

    return index.get(feedId);
}

// The cached lists as layouts read them: one not read yet counts as empty, and All items as List. A layout this build
// doesn't know (a newer API's) counts as none, so it never reaches the views' lookup.
export function layoutSources(lists: CachedLists): LayoutSources {
    return {
        allItems: known(lists.preferences?.preferences.layout) ?? 'list',
        uncategorized: known(lists.preferences?.preferences.uncategorizedLayout),
        categories: (lists.categories?.categories ?? []).map((entry) => ({ ...entry, layout: known(entry.layout) })),
        feeds: (lists.subscriptions?.subscriptions ?? []).map((entry) => ({ ...entry, layout: known(entry.layout) })),
    };
}

// The sources as the query cache holds them now, for code that runs outside a render (a press, an Undo).
export function readLayoutSources(client: QueryClient): LayoutSources {
    return layoutSources({
        categories: client.getQueryData(categoriesQuery.queryKey),
        subscriptions: client.getQueryData(subscriptionsQuery.queryKey),
        preferences: client.getQueryData(preferencesQuery.queryKey),
    });
}

function known(layout: string | null | undefined): PageLayout | null {
    return (PAGE_LAYOUTS as readonly (string | null | undefined)[]).includes(layout) ? (layout as PageLayout) : null;
}

// '' for a page the lists don't hold.
export function pageName(scope: ItemScope, sources: LayoutSources): string {
    if (scope.kind === 'all')
        return ALL_ITEMS_NAME;

    if (scope.kind === 'feed')
        return sources.feeds.find((feed) => feed.feedId === scope.id)?.title ?? '';

    return categoryLayout(scope.id, sources)?.name ?? '';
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

// Each layout's glyph, the same in the switcher, the page menu and Ctrl K.
export const LAYOUT_ICONS: Record<PageLayout, IconName> = { list: 'layout-list', media: 'layout-media', cards: 'layout-cards' };

// "All items" -> "All items'", "Design" -> "Design's".
export function possessive(name: string): string {
    return /s$/i.test(name) ? `${name}'` : `${name}'s`;
}
