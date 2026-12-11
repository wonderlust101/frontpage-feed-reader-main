// Which empty state a list with no articles shows: no feeds at all, a category with no feeds in it, Uncategorized with
// every feed filed, or feeds that haven't posted yet. Until the subscriptions are known, it waits rather than guess.

import { UNCATEGORIZED, type Subscription } from '@frontpage/shared';
import type { ItemScope } from '@/features/items/items-query';

// `caught-up`: the "Unread" filter is on and nothing is unread.
export type EmptyKind = 'no-feeds' | 'empty-category' | 'all-filed' | 'waiting' | 'caught-up';

export function emptyKind(scope: ItemScope, subscriptions: Subscription[] | null): EmptyKind {
    if (subscriptions === null)
        return 'waiting';

    if (scope.kind === 'all')
        return subscriptions.length === 0 ? 'no-feeds' : 'waiting';

    if (scope.kind === 'category') {
        const categoryId = scope.id === UNCATEGORIZED ? null : scope.id;

        if (subscriptions.some((entry) => entry.categoryId === categoryId))
            return 'waiting';

        // "Every feed is in a category" would be untrue of a reader who follows none.
        if (categoryId === null)
            return subscriptions.length === 0 ? 'no-feeds' : 'all-filed';

        return 'empty-category';
    }

    return 'waiting';
}
