// Which empty state a list with no articles shows. What the page holds wins (no feeds, none in this category, all filed);
// only a page with feeds is caught up (the "Unread" filter on) or waiting; with subscriptions unknown, it assumes feeds.

import { UNCATEGORIZED, type Subscription } from '@frontpage/shared';
import type { EmptyKind } from '@/features/items/list-empty-kind';
import type { ItemScope } from '@/features/items/items-query';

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

// A guest's lists are the catalogue's: never without feeds, so only caught up, a quiet feed, or waiting (an empty catalogue).
// `total`: the list's articles in the window, null while unknown. A feed with none is quiet whatever the filter says.
export function guestEmptyKind(scope: ItemScope, unreadOnly: boolean, total: number | null): EmptyKind {
    if (scope.kind === 'feed' && total === 0)
        return 'quiet';

    if (unreadOnly)
        return 'caught-up';

    return scope.kind === 'feed' ? 'quiet' : 'waiting';
}
