'use client';

// The reader's library (categories, subscriptions, pins, mark all as read, page layouts), joined where one changes
// another. Made once, in the shell; each screen takes its actions with withFocus, so focus lands on its own rows.

import { useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useReaderCategories } from '@/features/categories/hooks/use-reader-categories';
import { categoriesQuery } from '@/features/categories/categories-query';
import { fieldOrNone, NO_FIELD } from '@/features/categories/fields';
import { UNCATEGORIZED_NAME, type CategoryFocus } from '@/features/categories/reader-categories';
import { useReadState } from '@/features/items/hooks/use-read-state';
import { pinEntriesOf, type PinEntry } from '@/features/pins/pins';
import { usePins } from '@/features/pins/hooks/use-pins';
import type { FeedDestination, FeedFocus } from '@/features/subscriptions/reader-subscriptions';
import { useReaderSubscriptions } from '@/features/subscriptions/hooks/use-reader-subscriptions';
import { subscriptionsQuery } from '@/features/subscriptions/subscriptions-query';
import { reloadList } from '@/lib/query/client';
import { CATEGORIES_KEY, ITEM_COUNTS_KEY, ITEMS_KEY } from '@/lib/query/keys';
import { useReadSync } from './use-read-sync';
import { useSetPageLayout } from './use-set-page-layout';

export type SharedLibrary = ReturnType<typeof useReaderLibrary>['shared'];

export type ReaderLibrary = ReturnType<SharedLibrary['withFocus']>;

// What each screen supplies so that focus, after a change, lands on that screen's own rows.
export type LibraryFocus = CategoryFocus & FeedFocus;

// `focus` is the shell's own (the sidebar's rows); `shared` goes to the screens inside it, which bind theirs. `readerKey`
// names the channel the reader's tabs share read changes on (none: they stay in this tab).
export function useReaderLibrary(focus: LibraryFocus, readerKey?: string) {
    const client = useQueryClient();
    // Subscriptions first, as categories call into them; a change to the unread counts reloads the categories' list.
    const subscriptions = useReaderSubscriptions({
        // Toasts name categories when an action finishes, which may be after a rename: the cache has the names as they are then.
        categoryName: (categoryId) =>
            categoryId === null ? UNCATEGORIZED_NAME : (client.getQueryData(categoriesQuery.queryKey)?.categories.find((category) => category.id === categoryId)?.name ?? 'its category'),
        // A move, unsubscribe or restore changes which articles each list holds, and the totals.
        onCountsChanged: () => {
            void reloadList(client, CATEGORIES_KEY);
            void reloadList(client, ITEM_COUNTS_KEY);
            void reloadList(client, ITEMS_KEY);
        },
    });
    const categories = useReaderCategories({
        // A delete moved their feeds to Uncategorized (shown at once), or Undo moved them back: the server knows which.
        onFeedsMoved: (categoryIds) => {
            subscriptions.uncategorize(categoryIds);
            void subscriptions.reload();
        },
    });
    const { setPageLayout, setPageLayouts } = useSetPageLayout({ categories, subscriptions });
    const categoryList = categories.state.categories;
    const subscriptionList = subscriptions.state.subscriptions;
    // Kept while neither list changes, so the sidebar's rows built from them needn't redraw.
    const pinEntries = useMemo<PinEntry[]>(() => pinEntriesOf(categoryList, subscriptionList), [categoryList, subscriptionList]);

    // The pins as they are when an action runs, which may be ahead of this render.
    function readEntries() {
        const categoryRows = client.getQueryData(categoriesQuery.queryKey)?.categories ?? [];
        const feedRows = client.getQueryData(subscriptionsQuery.queryKey)?.subscriptions ?? [];

        return pinEntriesOf(categoryRows, feedRows);
    }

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

    const shareRead = useReadSync(readerKey, categories.countUnread);
    const { setRead, markAllRead } = useReadState({
        onUnreadShifted: categories.shiftUnread,
        onUnreadCounted: categories.countUnread,
        onSaved: shareRead,
    });
    // Where a feed can move, Uncategorized last. Kept while the categories don't change, so rows drawn from it needn't
    // redraw.
    const destinations = useMemo<FeedDestination[]>(
        () => [
            ...categoryList.map((category) => ({ id: category.id, name: category.name, color: fieldOrNone(category.color).color })),
            { id: null, name: UNCATEGORIZED_NAME, color: NO_FIELD.color },
        ],
        [categoryList],
    );

    // A new object per call; each screen calls it once per render with its own focus.
    function withFocus(screenFocus: LibraryFocus) {
        return {
            categories: { ...categories, ...categories.withFocus(screenFocus) },
            subscriptions: { ...subscriptions, ...subscriptions.withFocus(screenFocus) },
            pins,
            pinEntries,
            destinations,
            setRead,
            markAllRead,
            setPageLayout,
            setPageLayouts,
        };
    }

    return { library: withFocus(focus), shared: { withFocus } };
}
