// Which empty state a list with no articles shows. What the page holds wins (no feeds, none in this category, all filed);
// only a page with feeds is caught up (the "Unread" filter on) or waiting; with subscriptions unknown, it assumes feeds.

import { UNCATEGORIZED, type Subscription } from '@frontpage/shared';
import type { ItemScope } from '@/features/items/items-query';

// `caught-up`: the "Unread" filter is on and nothing is unread.
export type EmptyKind = 'no-feeds' | 'empty-category' | 'all-filed' | 'waiting' | 'caught-up';

export function emptyKind(scope: ItemScope, subscriptions: Subscription[] | null, unreadOnly: boolean): EmptyKind {
    const hasFeeds = unreadOnly ? 'caught-up' : 'waiting';

    if (subscriptions === null)
        return hasFeeds;

    if (scope.kind === 'all')
        return subscriptions.length === 0 ? 'no-feeds' : hasFeeds;

    if (scope.kind === 'category') {
        const categoryId = scope.id === UNCATEGORIZED ? null : scope.id;

        if (subscriptions.some((entry) => entry.categoryId === categoryId))
            return hasFeeds;

        // "Every feed is in a category" would be untrue of a reader who follows none.
        if (categoryId === null)
            return subscriptions.length === 0 ? 'no-feeds' : 'all-filed';

        return 'empty-category';
    }

    return hasFeeds;
}
