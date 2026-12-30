// Renders the signed-in reader's library hook the way the shell does: inside a reader session seeded from fixtures.
// Call withDom() in the test file first.

import type { CategoriesResponse, CategoryListResponse, PreferencesResponse, Subscription, SubscriptionListResponse } from '@frontpage/shared';
import { QueryClientProvider, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { useEffect, type ReactNode } from 'react';
import { useReaderLibrary, type LibraryFocus, type ReaderLibrary } from '../../src/app/(app)/_hooks/use-reader-library';
import { ReaderProviders } from '../../src/app/(app)/_components/reader-providers';
import { ReaderSession, type ReaderLists } from '../../src/app/(app)/_components/reader-session';
import { SidebarDialogs } from '../../src/app/(app)/_components/sidebar-dialogs';
import { LibrarySourceContext } from '../../src/app/(app)/_lib/library-source';
import { READER_SOURCE } from '../../src/app/(app)/_lib/reader-source';
import { ReaderNavStoreProvider } from '../../src/app/(app)/_lib/reader-nav-store';
import { LayoutActionsContext, SharedLibraryContext, type LayoutActions } from '../../src/app/(app)/_lib/shared-library';
import { SidebarStoreProvider } from '../../src/app/(app)/_lib/sidebar-store';
import { TourStoreProvider } from '../../src/app/(app)/_lib/tour-store';
import { FeedbackProvider, useFeedbackStore } from '../../src/components/feedback/feedback-store';
import { trackNavigations } from './navigation';

export { navigations } from './navigation';

export const CATEGORY_LIST: CategoriesResponse = {
    categories: [
        { id: 'design', slug: 'design', name: 'Design', color: 'sky', position: 0, pinPosition: null, layout: null, unread: 3 },
        { id: 'film', slug: 'film', name: 'Film', color: null, position: 1, pinPosition: null, layout: null, unread: 0 },
    ],
    uncategorized: { unread: 1 },
    feeds: [
        { feedId: 'f-css', unread: 2 },
        { feedId: 'f-ux', unread: 1 },
        { feedId: 'f-misc', unread: 1 },
    ],
    unreadTotal: 4,
    itemTotal: 10,
    counts: {
        total: { items: 10, unread: 4 },
        categories: [
            { categoryId: 'design', items: 7, unread: 3 },
            { categoryId: 'film', items: 0, unread: 0 },
            { categoryId: null, items: 3, unread: 1 },
        ],
        feeds: [
            { feedId: 'f-css', categoryId: 'design', items: 5, unread: 2 },
            { feedId: 'f-ux', categoryId: 'design', items: 2, unread: 1 },
            { feedId: 'f-misc', categoryId: null, items: 3, unread: 1 },
        ],
    },
};

// The feedback store of the library rendered last, for shownToast() and announced().
let feedback: ReturnType<typeof useFeedbackStore> | undefined;

export const SUBSCRIPTION_LIST: SubscriptionListResponse = {
    subscriptions: [subscription('s-css', 'f-css', 'CSS-Tricks', 'design'), subscription('s-ux', 'f-ux', 'UX Collective', 'design'), subscription('s-misc', 'f-misc', 'Misc', null)],
};

export const PREFERENCES: PreferencesResponse = { preferences: { layout: 'list', uncategorizedLayout: null, isLayoutPicked: true, seen: [] } };

export interface FixtureLists {
    categories: CategoryListResponse | null;
    subscriptions: SubscriptionListResponse | null;
    preferences: PreferencesResponse | null;
}

const DEFAULT_LISTS: FixtureLists = { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES };

// `readerKey` opens the channel the reader's tabs share read changes on.
export function renderReaderLibrary(lists: FixtureLists = DEFAULT_LISTS, readerKey?: string) {
    trackNavigations();

    function Session({ children }: { children: ReactNode }) {
        return (
            <ReaderSession lists={lists}>
                <FeedbackProvider>
                    <ReaderNavStoreProvider>{children}</ReaderNavStoreProvider>
                </FeedbackProvider>
            </ReaderSession>
        );
    }

    // The session's cache, for tests that wait on it.
    let client: QueryClient | undefined;
    const { focus, calls: focusCalls } = recordingFocus();
    const rendered = renderHook(
        () => {
            client = useQueryClient();
            feedback = useFeedbackStore();

            return useReaderLibrary(focus, readerKey).library;
        },
        { wrapper: Session },
    );

    return { ...rendered, client: found(client), focusCalls };
}

// A screen's focus, recorded: each entry is where an action sent it ("categories:design", "feeds:s-css", "home").
export function recordingFocus(): { focus: LibraryFocus; calls: string[] } {
    const calls: string[] = [];

    return {
        calls,
        focus: {
            categories: (ids) => void calls.push(`categories:${ids.join()}`),
            feeds: (feeds) => void calls.push(`feeds:${feeds.map((feed) => feed.id).join()}`),
            home: () => void calls.push('home'),
        },
    };
}

// A fixture lookup that must succeed: fails the test with a clear message instead of a TypeError later.
export function found<T>(value: T | undefined): T {
    if (value === undefined)
        throw new Error('Fixture lookup found nothing');

    return value;
}

export type { ReaderLibrary };

// The toast on screen in the library rendered last.
export function shownToast() {
    return feedback?.getState().queue.shown ?? null;
}

// What a screen reader heard last, with no toast, in the library rendered last.
export function announced() {
    return feedback?.getState().said.message ?? '';
}

export function subscription(id: string, feedId: string, title: string, categoryId: string | null): Subscription {
    return {
        id,
        feedId,
        slug: feedId,
        url: `https://example.test/${feedId}.xml`,
        title,
        customTitle: null,
        feedTitle: title,
        siteUrl: null,
        iconUrl: null,
        categoryId,
        health: 'active',
        lastSuccessAt: null,
        lastFetchedAt: null,
        lastError: null,
        createdAt: '2026-11-01T00:00:00.000Z',
        pinPosition: null,
        layout: null,
    };
}

// The shell's one library and its layout actions for a screen rendered without the shell (Settings), as the shell provides
// them, with the reader-nav store a layout change keeps the reader's place in.
export function SharedLibrary({ children }: { children: ReactNode }) {
    return (
        <ReaderNavStoreProvider>
            <TourStoreProvider init={null}>
                <SharedLibraryValue>{children}</SharedLibraryValue>
            </TourStoreProvider>
        </ReaderNavStoreProvider>
    );
}

function SharedLibraryValue({ children }: { children: ReactNode }) {
    const { library, shared } = useReaderLibrary(recordingFocus().focus);
    const layoutActions: LayoutActions = { setPageLayout: library.setPageLayout };

    return (
        <SharedLibraryContext value={shared}>
            <LayoutActionsContext value={layoutActions}>{children}</LayoutActionsContext>
        </SharedLibraryContext>
    );
}

// What the shell puts around every screen (the reader's session, library, toasts, and the sidebar's questions), without the
// shell itself.
export function ReaderScreen({ lists = DEFAULT_LISTS, verifyFor = null, children }: { lists?: FixtureLists; verifyFor?: string | null; children: ReactNode }) {
    return (
        <ReaderSession lists={lists}>
            <LibrarySourceContext value={READER_SOURCE}>
                <FeedbackProvider>
                    <SidebarStoreProvider init={{ sort: 'yours', pathname: '/all', openCategory: null }}>
                        <ReaderNavStoreProvider>
                            <ReaderScreenContent verifyFor={verifyFor}>{children}</ReaderScreenContent>
                        </ReaderNavStoreProvider>
                    </SidebarStoreProvider>
                </FeedbackProvider>
            </LibrarySourceContext>
        </ReaderSession>
    );
}

function ReaderScreenContent({ verifyFor, children }: { verifyFor: string | null; children: ReactNode }) {
    const { library, shared } = useReaderLibrary(recordingFocus().focus);
    const store = useFeedbackStore();

    useEffect(() => {
        feedback = store;
    });

    return (
        <ReaderProviders library={library} shared={shared} verifyFor={verifyFor}>
            {children}
            <SidebarDialogs library={library} rows={{ categories: [], pinned: [], shownCategories: [] }} />
        </ReaderProviders>
    );
}

// A test's query cache with the signed-in reader's library source, as the shell provides it.
export function ReaderQueries({ client, children }: { client: QueryClient; children: ReactNode }) {
    return (
        <QueryClientProvider client={client}>
            <LibrarySourceContext value={READER_SOURCE}>{children}</LibrarySourceContext>
        </QueryClientProvider>
    );
}

// A reader session seeded from `lists`, with the signed-in reader's library source, as the shell provides it.
export function ReaderSourceSession({ lists, children }: { lists: ReaderLists; children: ReactNode }) {
    return (
        <ReaderSession lists={lists}>
            <LibrarySourceContext value={READER_SOURCE}>{children}</LibrarySourceContext>
        </ReaderSession>
    );
}
