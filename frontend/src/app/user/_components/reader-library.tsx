'use client';

// The signed-in reader's library in the browser: categories, subscriptions and pins, and mark all as read (their toasts go
// through the feedback store). The shell owns it; the sidebar and Settings are two views of this one copy, so a change in either shows in
// both at once. It lives with the route because it joins features, which never import each other.

import type { CategoryListResponse, SubscriptionListResponse } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useMemo } from 'react';
import { useReaderCategories } from '@/features/categories/hooks/use-reader-categories';
import { categoriesQuery } from '@/features/categories/categories-query';
import { fieldOrNone, NO_FIELD } from '@/features/categories/fields';
import { UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import { useMarkAllRead } from '@/features/items/use-mark-all-read';
import { pinEntriesOf, type PinEntry } from '@/features/pins/pins';
import { usePins } from '@/features/pins/use-pins';
import type { FeedDestination } from '@/features/subscriptions/components/feed-row-menu';
import { useReaderSubscriptions } from '@/features/subscriptions/hooks/use-reader-subscriptions';
import { subscriptionsQuery } from '@/features/subscriptions/subscriptions-query';

// Each list is null when the server couldn't read it; the browser then asks for it again (ReaderSession).
export type ReaderLibraryLists = { categories: CategoryListResponse | null; subscriptions: SubscriptionListResponse | null };

export type ReaderLibrary = ReturnType<typeof useReaderLibraryStore>;

export const ReaderLibraryContext = createContext<ReaderLibrary | null>(null);

export function useReaderLibraryStore() {
    const client = useQueryClient();
    const categories = useReaderCategories({
        // A delete moved their feeds to Uncategorized (shown at once), or Undo moved them back: the server knows which.
        onFeedsMoved: (categoryIds) => {
            subscriptions.uncategorize(categoryIds);
            void subscriptions.reload();
        },
    });
    const subscriptions = useReaderSubscriptions({
        // Toasts name categories when an action finishes, which may be after a rename: the cache has the names as they are then.
        categoryName: (categoryId) =>
            categoryId === null ? UNCATEGORIZED_NAME : (client.getQueryData(categoriesQuery.queryKey)?.categories.find((category) => category.id === categoryId)?.name ?? 'its category'),
        onCountsChanged: () => void categories.reload(),
    });
    const categoryList = categories.state.categories;
    const subscriptionList = subscriptions.state.subscriptions;
    // Kept while neither list changes, so the sidebar's rows built from them needn't redraw.
    const pinEntries = useMemo<PinEntry[]>(() => pinEntriesOf(categoryList, subscriptionList), [categoryList, subscriptionList]);
    const pins = usePins({
        readEntries,
        place: (placements) => {
            categories.placePins(placements.filter((placement) => placement.type === 'category'));
            subscriptions.placePins(placements.filter((placement) => placement.type === 'feed'));
        },
        reload: () => {
            void categories.reload();
            void subscriptions.reload();
        },
    });

    // The pins as they are when an action runs, which may be ahead of this render.
    function readEntries() {
        const categoryRows = client.getQueryData(categoriesQuery.queryKey)?.categories ?? [];
        const feedRows = client.getQueryData(subscriptionsQuery.queryKey)?.subscriptions ?? [];

        return pinEntriesOf(categoryRows, feedRows);
    }

    const { markAllRead } = useMarkAllRead({ onCountsChanged: () => void categories.reload() });
    // Where a feed can move, Uncategorized last. Kept while the categories don't change, so rows drawn from it needn't
    // redraw.
    const destinations = useMemo<FeedDestination[]>(
        () => [
            ...categoryList.map((category) => ({ id: category.id, name: category.name, color: fieldOrNone(category.color ?? undefined).color })),
            { id: null, name: UNCATEGORIZED_NAME, color: NO_FIELD.color },
        ],
        [categoryList],
    );

    return { categories, subscriptions, pins, pinEntries, destinations, markAllRead };
}

export function useReaderLibrary(): ReaderLibrary {
    const library = use(ReaderLibraryContext);

    if (!library)
        throw new Error('useReaderLibrary is only for pages inside the reader shell');

    return library;
}
