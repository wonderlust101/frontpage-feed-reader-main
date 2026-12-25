// Where to go once a list is read: the first other category with something unread, in the reader's own order, Uncategorized
// last.

import { UNCATEGORIZED, type CategoryListResponse } from '@frontpage/shared';
import { formatCount } from '@/components/app-shell/nav-entries';
import { UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import type { NextUp } from '@/features/items/components/list-all-read';
import type { ItemScope } from '@/features/items/items-query';
import { readerCategoryHref } from '@/lib/routes';

export function nextUnread(scope: ItemScope, { categories, uncategorized }: CategoryListResponse): NextUp | undefined {
    // All Items read is everything read, whatever a count not yet refreshed says.
    if (scope.kind === 'all')
        return undefined;

    const next = [...categories, { id: UNCATEGORIZED, slug: UNCATEGORIZED, name: UNCATEGORIZED_NAME, unread: uncategorized?.unread ?? 0 }].find(
        (category) => category.unread > 0 && !(scope.kind === 'category' && scope.id === category.id),
    );
    const unread = formatCount(next?.unread);

    return next && unread ? { name: next.name, href: readerCategoryHref(next.slug), unread } : undefined;
}
