// Which empty state a list with no articles shows: no feeds at all, a category with no feeds in it, or feeds that
// haven't posted yet. Until the subscriptions are known, it waits rather than guess.

import { UNCATEGORIZED, type Subscription } from '@frontpage/shared';
import type { ItemScope } from '@/features/items/items-query';

export type EmptyKind = 'no-feeds' | 'empty-category' | 'waiting';

export function emptyKind(scope: ItemScope, subscriptions: Subscription[] | null): EmptyKind {
    if (subscriptions === null)
        return 'waiting';

    if (scope.kind === 'all')
        return subscriptions.length === 0 ? 'no-feeds' : 'waiting';

    if (scope.kind === 'category') {
        const categoryId = scope.id === UNCATEGORIZED ? null : scope.id;

        return subscriptions.some((entry) => entry.categoryId === categoryId) ? 'waiting' : 'empty-category';
    }

    return 'waiting';
}
