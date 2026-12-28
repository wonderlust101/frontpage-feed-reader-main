// What a layout change says aloud: the page that changed, and the pages that follow it and changed with it.

import { UNCATEGORIZED, type PageLayout } from '@frontpage/shared';
import type { ScopeIds } from '@/features/items/items-query';
import { layoutName } from '@/features/items/page-layouts';
import { HOME_NAME } from '@/lib/home-name';
import { pageName, possessive, resolveLayout, type LayoutSources } from './resolve-layout';

// Each announcement says which page changed, and which pages that follow it changed with it (the clause goes when none do).
export function doneWords(scope: ScopeIds, layout: PageLayout | null, sources: LayoutSources): { lead: string; message: string } {
    const { layout: shown, parent } = resolveLayout(scope, sources);

    if (scope.kind === 'all')
        return { lead: HOME_NAME, message: `now shows ${layoutName(shown)}${followers(followingAllItems(sources))}.` };

    const ownFeeds = sources.feeds.filter((feed) => feed.layout === null && (feed.categoryId ?? UNCATEGORIZED) === scope.id).length;
    const along = scope.kind === 'category' ? followers([counted(ownFeeds, 'of its feeds', 'of its feeds')]) : '';

    if (layout === null)
        return { lead: pageName(scope, sources), message: `now shows ${possessive(parent?.name ?? HOME_NAME)} layout (${layoutName(shown)})${along}.` };

    return { lead: pageName(scope, sources), message: `now shows ${layoutName(shown)}${along}.` };
}

// ", and so do 2 categories and 3 feeds"; '' for none. Each part is counted() and '' when its count is 0.
function followers(parts: string[]): string {
    const named = parts.filter(Boolean);

    if (named.length === 0)
        return '';

    return `, and so ${named.length === 1 && named[0]?.startsWith('1 ') ? 'does' : 'do'} ${named.join(' and ')}`;
}

function counted(count: number, one: string, many: string): string {
    return count === 0 ? '' : `${count} ${count === 1 ? one : many}`;
}

// Categories (Uncategorized among them, when it holds a feed) and feeds that take All Items' layout, directly or through
// their category.
function followingAllItems(sources: LayoutSources): string[] {
    const categoryLayout = (id: string | null) => (id === null ? sources.uncategorized : sources.categories.find((entry) => entry.id === id)?.layout ?? null);
    const categoryFollows = (id: string | null) => categoryLayout(id) === null;
    const hasUncategorized = sources.feeds.some((feed) => feed.categoryId === null);
    const categories = sources.categories.filter((entry) => entry.layout === null).length + (hasUncategorized && sources.uncategorized === null ? 1 : 0);
    const feeds = sources.feeds.filter((feed) => feed.layout === null && categoryFollows(feed.categoryId)).length;

    return [counted(categories, 'category', 'categories'), counted(feeds, 'feed', 'feeds')];
}
