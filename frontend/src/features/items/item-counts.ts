// The numbers under a list's title: totals from /api/items/counts, unread from the sidebar's list.

import { UNCATEGORIZED, type CategoryListResponse, type ItemCountsResponse } from '@frontpage/shared';
import type { ItemScope } from './items-query';

// null when the answer doesn't have the scope.
export function totalFor(scope: ItemScope, counts: ItemCountsResponse): number | null {
    if (scope.kind === 'all')
        return counts.total.items;

    if (scope.kind === 'feed')
        return counts.feeds.find((feed) => feed.feedId === scope.id)?.items ?? null;

    const categoryId = scope.id === UNCATEGORIZED ? null : scope.id;

    return counts.categories.find((category) => category.categoryId === categoryId)?.items ?? null;
}

// 0 when the list doesn't have the scope.
export function unreadFor(scope: ItemScope, list: CategoryListResponse): number {
    if (scope.kind === 'all')
        return list.unreadTotal;

    if (scope.kind === 'feed')
        return list.feeds.find((feed) => feed.feedId === scope.id)?.unread ?? 0;

    if (scope.id === UNCATEGORIZED)
        return list.uncategorized?.unread ?? 0;

    return list.categories.find((category) => category.id === scope.id)?.unread ?? 0;
}

export function countsLine(unread: number, total: number | null): string | null {
    if (total === null)
        return null;

    if (total === 0)
        return 'No articles yet';

    // Everything unread: the total would only repeat the number.
    if (unread === total)
        return `${unread.toLocaleString()} unread`;

    const articles = `${total.toLocaleString()} ${total === 1 ? 'article' : 'articles'}`;

    return unread > 0 ? `${unread.toLocaleString()} unread · ${articles}` : articles;
}
