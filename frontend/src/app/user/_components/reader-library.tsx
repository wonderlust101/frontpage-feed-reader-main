'use client';

// The signed-in reader's library in the browser: categories, subscriptions and pins, mark all as read, and the one toast
// they share. The shell owns it; the sidebar and Settings are two views of this one copy, so a change in either shows in
// both at once. It lives with the route because it joins features, which never import each other.

import type { CategoryListResponse, SubscriptionListResponse } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useMemo, useState } from 'react';
import { useToastQueue } from '@/components/app-shell/use-toast-queue';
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
    const toasts = useToastQueue();
    // What a screen reader hears of a change that shows no toast (a reorder) or ends one (an Undo), from one polite region
    // the shell draws.
    const [said, setSaid] = useState({ message: '', count: 0 });
    // Every other message ends in a no-break space, so the same words twice running (a second "Moved back") still change
    // the region's text, and are read again; screen readers don't speak the space.
    const announcement = said.message + (said.count % 2 === 1 ? '\u00A0' : '');

    function announce(message: string) {
        setSaid((last) => ({ message, count: last.count + 1 }));
    }

    const categories = useReaderCategories({
        toasts,
        // A delete moved their feeds to Uncategorized (shown at once), or Undo moved them back: the server knows which.
        onFeedsMoved: (categoryIds) => {
            subscriptions.uncategorize(categoryIds);
            void subscriptions.reload();
        },
    });
    const subscriptions = useReaderSubscriptions({
        toasts,
        // Toasts name categories when an action finishes, which may be after a rename: the cache has the names as they are then.
        categoryName: (categoryId) =>
            categoryId === null ? UNCATEGORIZED_NAME : (client.getQueryData(categoriesQuery.queryKey)?.categories.find((category) => category.id === categoryId)?.name ?? 'its category'),
        onCountsChanged: () => void categories.reload(),
        announce,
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
        toasts,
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

    const { markAllRead } = useMarkAllRead({ toasts, onCountsChanged: () => void categories.reload() });
    // Where a feed can move, Uncategorized last. Kept while the categories don't change, so rows drawn from it needn't
    // redraw.
    const destinations = useMemo<FeedDestination[]>(
        () => [
            ...categoryList.map((category) => ({ id: category.id, name: category.name, color: fieldOrNone(category.color ?? undefined).color })),
            { id: null, name: UNCATEGORIZED_NAME, color: NO_FIELD.color },
        ],
        [categoryList],
    );

    return { toasts, announcement, announce, categories, subscriptions, pins, pinEntries, destinations, markAllRead };
}

export function useReaderLibrary(): ReaderLibrary {
    const library = use(ReaderLibraryContext);

    if (!library)
        throw new Error('useReaderLibrary is only for pages inside the reader shell');

    return library;
}
