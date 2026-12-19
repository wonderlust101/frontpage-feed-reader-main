'use client';

// A list page's title and colour from the reader's cached lists, so a rename shows at once; the server's until then.

import { UNCATEGORIZED } from '@frontpage/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { categoriesQuery } from '@/features/categories/categories-query';
import { fieldOrNone, NO_FIELD } from '@/features/categories/fields';
import type { ItemScope } from '@/features/items/items-query';
import { subscriptionsQuery } from '@/features/subscriptions/subscriptions-query';

export function useListTitle(scope: ItemScope, initial: { title: string; color: string }): { title: string; color: string } {
    const { data: categories } = useQuery(categoriesQuery);
    const { data: subscriptions } = useQuery(subscriptionsQuery);
    const feed = scope.kind === 'feed' ? subscriptions?.subscriptions.find((entry) => entry.feedId === scope.id) : undefined;
    const categoryId = scope.kind === 'category' ? scope.id : feed?.categoryId;
    const category = categoryId && categoryId !== UNCATEGORIZED ? categories?.categories.find((entry) => entry.id === categoryId) : undefined;

    const title = (scope.kind === 'feed' ? feed?.title : category?.name) ?? initial.title;
    // A feed moved to Uncategorized takes its stone, not the colour of the category it left.
    const color = category ? fieldOrNone(category.color).color : feed?.categoryId === null ? NO_FIELD.color : initial.color;

    const isRetitled = useRef(false);

    useEffect(() => {
        // The server titled the tab with the name it had; a rename here updates it too (back to that name included), in the
        // layout's own format.
        if (title === initial.title && !isRetitled.current)
            return;

        isRetitled.current = true;
        document.title = `${title} · Frontpage`;
    }, [title, initial.title]);

    return { title, color };
}
