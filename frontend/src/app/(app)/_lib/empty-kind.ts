// Which empty state a list with no articles shows. What the page holds wins (no feeds, none in this category, all filed);
// only a page with feeds is caught up (the "Unread" filter on) or waiting; with subscriptions unknown, it assumes feeds.

import { UNCATEGORIZED, type Subscription } from '@frontpage/shared';
import type { ItemScope } from '@/features/items/items-query';

// `caught-up`: the "Unread" filter is on and nothing is unread. `quiet`: a guest's feed with nothing in the 30 days guest
// pages show.
export type EmptyKind = 'no-feeds' | 'empty-category' | 'all-filed' | 'waiting' | 'caught-up' | 'quiet';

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
export function guestEmptyKind(scope: ItemScope, unreadOnly: boolean): EmptyKind {
    if (unreadOnly)
        return 'caught-up';

    return scope.kind === 'feed' ? 'quiet' : 'waiting';
}
