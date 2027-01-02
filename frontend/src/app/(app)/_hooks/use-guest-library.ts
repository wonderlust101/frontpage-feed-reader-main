'use client';

// A guest's read and layout actions, kept on the device: read marks and cut-offs in localStorage, layouts in a cookie.
// The device's marks are laid over the cache after mount, on each new list or article, and when another tab saves.

import type { CategoryListResponse, GuestFeedListResponse, ItemCountsResponse, ItemListResponse, ItemResponse, ItemSummary, PageLayout, PreferencesResponse, SubscriptionListResponse } from '@frontpage/shared';
import { useQueries, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { readerCategoriesReducer, type ReaderCategoriesAction } from '@/features/categories/reader-categories';
import { readGuestLayouts, guestLayoutsCookie, withGuestLayout, withoutGuestLayout } from '@/features/guest/guest-layouts';
import { guestCategories, guestPreferences, withGuestLayouts } from '@/features/guest/guest-library';
import { GUEST_FEEDS_KEY, GUEST_SINCE_KEY, guestSinceQuery } from '@/features/guest/guest-query';
import { isGuestScope } from '@/features/guest/guest-scope';
import { readMarks, saveReadMarks, useReadMarks } from '@/features/guest/hooks/use-read-marks';
import { countsSinces, guestUnread, isNeighbourRead, isUnread, markAll, markItems, type MarkableItem, type ReadMarks } from '@/features/guest/read-marks';
import { isFocusLostToToast, MARKED_GROUP, markedToast } from '@/features/items/marked-toast';
import { unreadShifts } from '@/features/items/read-state';
import { firstPageAsOf, markCachedItems, markCachedScope } from '@/features/items/read-sync';
import { inList } from '@/lib/home-name';
import { CATEGORIES_KEY, ITEM_COUNTS_KEY, ITEM_KEY, ITEMS_KEY, PREFERENCES_KEY, SUBSCRIPTIONS_KEY, type ScopeIds } from '@/lib/query/keys';
import { doneWords } from '../_lib/layout-words';
import { useReaderNavStore } from '../_lib/reader-nav-store';
import { readLayoutSources } from '../_lib/resolve-layout';
import type { LayoutActions, ReadActions } from '../_lib/shared-library';
import type { UnreadCount } from '../_lib/unread-count';

const HOUR_MS = 3_600_000;

export function useGuestLibrary(): { readActions: ReadActions; layoutActions: LayoutActions; unreadCount: UnreadCount } {
    const client = useQueryClient();
    const toasts = useFeedbackActions();
    const readerNav = useReaderNavStore();
    // null in the server's paint and the hydration paint: rows paint unread first, then take the device's marks.
    const marks = useReadMarks();
    const sinces = marks ? countsSinces(marks) : [];
    // The API's counts for each cut-off; null until all have answered. Lost once one has failed, and while it is read again.
    const { answers, isLost } = useQueries({
        queries: sinces.map((since) => guestSinceQuery(since)),
        combine: (results) => ({
            answers: results.every((result) => result.data) ? results.map((result) => result.data!) : null,
            isLost: results.some((result) => !result.data && result.errorUpdatedAt > 0),
        }),
    });

    // Moves the categories' counts at once; the counts worked out from the marks then settle them.
    function dispatch(action: ReaderCategoriesAction) {
        client.setQueryData<CategoryListResponse>(CATEGORIES_KEY, (list) => list && readerCategoriesReducer(list, action));
    }

    const setRead = async (items: ItemSummary[], isRead: boolean): Promise<boolean> => {
        // The device decides, not the cache: before the marks are laid over, a row read by a cut-off still says unread.
        const marks = readMarks();
        const changing = items.filter((item) => isUnread(item, marks) === isRead);

        if (changing.length === 0)
            return true;

        saveReadMarks(markItems(marks, changing, isRead));
        markCachedItems(client, changing.map((item) => item.id), isRead);
        dispatch({ type: 'unreadShifted', shifts: unreadShifts(changing, isRead) });

        return true;
    };

    // A cut-off for the scope, saved at once; Undo takes back what it changed.
    const markAllRead = async (scope: ScopeIds, name: string, refocus?: () => void): Promise<boolean> => {
        const feeds = client.getQueryData<GuestFeedListResponse>(GUEST_FEEDS_KEY)?.feeds ?? [];
        const { state, undo } = markAll(readMarks(), scope, cutoffFor(client, scope), feeds, cachedItems(client));
        const inScope = feeds.filter((feed) => scope.kind === 'all' || (scope.kind === 'feed' ? feed.id === scope.id : feed.categoryId === scope.id));

        saveReadMarks(state);
        markCachedScope(client, scope);
        dispatch({ type: 'unreadCounted', feeds: inScope.map((feed) => ({ feedId: feed.id, categoryId: feed.categoryId, unread: 0 })) });

        function unmark() {
            const isFocusLost = isFocusLostToToast();

            toasts.withdraw(MARKED_GROUP);

            if (isFocusLost)
                refocus?.();

            saveReadMarks(undo(readMarks()));
        }

        toasts.show(markedToast(`Everything ${inList(name)}`, unmark, refocus));

        return true;
    };

    // Kept in the cookie the server reads, so the next first paint has it. All Items always has a layout of its own.
    const setPageLayout = async (scope: ScopeIds, layout: PageLayout | null): Promise<boolean> => {
        if (!isGuestScope(scope) || (scope.kind === 'all' && layout === null))
            return false;

        const layouts = layout ? withGuestLayout(readGuestLayouts(), scope, layout) : withoutGuestLayout(readGuestLayouts(), scope);
        const categories = client.getQueryData<CategoryListResponse>(CATEGORIES_KEY);
        const relaid = withGuestLayouts({ categories, subscriptions: client.getQueryData<SubscriptionListResponse>(SUBSCRIPTIONS_KEY) }, layouts);

        readerNav.getState().captureLayoutAnchor();
        document.cookie = guestLayoutsCookie(layouts);
        client.setQueryData<PreferencesResponse>(PREFERENCES_KEY, guestPreferences(layouts));

        if (relaid.categories)
            client.setQueryData<CategoryListResponse>(CATEGORIES_KEY, relaid.categories);

        if (relaid.subscriptions)
            client.setQueryData<SubscriptionListResponse>(SUBSCRIPTIONS_KEY, relaid.subscriptions);

        const { lead, message } = doneWords(scope, layout, readLayoutSources(client, 'list'));

        toasts.announce(`${lead} ${message}`);

        return true;
    };

    // Made once and calling the latest functions when used, so the rows reading them (memo, measured) never redraw for it.
    const latest = useRef({ setRead, markAllRead });
    const [readActions] = useState<ReadActions>(() => ({
        setRead: (...args) => latest.current.setRead(...args),
        markAllRead: (scope, name, refocus) => latest.current.markAllRead(scope, name, refocus),
    }));

    useLayoutEffect(() => {
        latest.current = { setRead, markAllRead };
    });

    // The marks over what's cached now, and over each list or article cached later (a server's first page comes in as is).
    useEffect(() => {
        if (!marks)
            return;

        overlayReadMarks(client, marks);

        // A new list or article, or one read again from the API (a write of its own is manual, so the overlay can't loop).
        return client.getQueryCache().subscribe((event) => {
            const isFetched = event.type === 'added' || (event.type === 'updated' && event.action.type === 'success' && !event.action.manual);

            if (isFetched && (event.query.queryKey[0] === ITEMS_KEY[0] || event.query.queryKey[0] === ITEM_KEY[0]))
                queueMicrotask(() => overlayReadMarks(client, readMarks()));
        });
    }, [client, marks]);

    // The counts from the API's numbers and the marks, whenever either changes (a read here or in another tab).
    useEffect(() => {
        if (!marks || !answers)
            return;

        const counts = guestUnread(Object.fromEntries(countsSinces(marks).map((since, index) => [since, answers[index]!])), marks, new Date());
        const feeds = client.getQueryData<GuestFeedListResponse>(GUEST_FEEDS_KEY)?.feeds;

        if (!counts)
            return;

        client.setQueryData<ItemCountsResponse>(ITEM_COUNTS_KEY, counts);

        if (feeds)
            client.setQueryData<CategoryListResponse>(CATEGORIES_KEY, guestCategories(feeds, readGuestLayouts(), counts));
    }, [client, marks, answers]);

    const countAgain = () => client.refetchQueries({ queryKey: GUEST_SINCE_KEY, type: 'active' });

    return { readActions, layoutActions: { setPageLayout }, unreadCount: { isLost, countAgain } };
}

// Each cached row and article as the device has it. A neighbour carries no first-seen time: only an unread mark counts.
function overlayReadMarks(client: QueryClient, marks: ReadMarks) {
    const read = new Set<string>();
    const unread = new Set<string>();

    for (const item of cachedItems(client))
        (isUnread(item, marks) ? unread : read).add(item.id);

    const articles = client.getQueriesData<ItemResponse>({ queryKey: ITEM_KEY });
    const neighbours = articles.flatMap(([, response]) => (response ? [response.newer, response.older] : []));

    for (const neighbour of neighbours) {
        if (neighbour && !read.has(neighbour.id) && !unread.has(neighbour.id))
            (isNeighbourRead(neighbour.id, marks) ? read : unread).add(neighbour.id);
    }

    markCachedItems(client, read, true);
    markCachedItems(client, unread, false);
}

// Up to when Mark as Read marks: now, unless the device's clock and the time the server read the list are over an hour apart.
// The clock is wrong then, or the list is old: either way, what came after it hasn't been shown.
function cutoffFor(client: QueryClient, scope: ScopeIds): Date {
    const now = new Date();
    const readAt = new Date(firstPageAsOf(client, scope) ?? now);

    return Math.abs(now.getTime() - readAt.getTime()) > HOUR_MS ? readAt : now;
}

// Every cached row and article (not their neighbours, which carry no first-seen time).
function cachedItems(client: QueryClient): MarkableItem[] {
    const lists = client.getQueriesData<InfiniteData<ItemListResponse>>({ queryKey: ITEMS_KEY });
    const rows = lists.flatMap(([, data]) => data?.pages.flatMap((page) => page.items) ?? []);
    const articles = client.getQueriesData<ItemResponse>({ queryKey: ITEM_KEY }).flatMap(([, response]) => (response ? [response.item] : []));

    return [...rows, ...articles];
}
