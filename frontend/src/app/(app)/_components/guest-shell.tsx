'use client';

// The guest's shell: its own query cache (never a reader's, and a 401 there ends no session), filled from the lists the
// layout built from the catalogue and the layout cookie, and the guest's library source, read and layout actions.

import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { use, useEffect, useState, type ReactNode } from 'react';
import { AppShell } from '@/components/app-shell/app-shell';
import { ShellCategoryList } from '@/components/app-shell/category-list/category-list';
import type { ShellCategory, ShellView } from '@/components/app-shell/nav-entries';
import type { SearchSource } from '@/components/app-shell/search/search-results';
import { FeedbackProvider, useFeedbackActions } from '@/components/feedback/feedback-store';
import { UNDO_WINDOW_MS } from '@/components/feedback/toast-queue';
import { takeSignedOutFlag } from '@/features/auth/signed-out-flag';
import { CategoryRowMenu } from '@/features/categories/components/category-row-menu';
import { findGuestCategory, GUEST_CATEGORIES, guestCategoryColor } from '@/features/categories/guest-categories';
import { NO_FIELD } from '@/features/categories/fields';
import { useGuestCategoryFields } from '@/features/categories/hooks/use-guest-category-fields';
import type { GuestLists } from '@/features/guest/guest-library';
import { GUEST_FEEDS_KEY, guestFeedsQuery } from '@/features/guest/guest-query';
import { createQueryClient } from '@/lib/query/client';
import { READER_HOME, readerCategoryHref, readerFeedHref, signInHref } from '@/lib/routes';
import { seedReaderCache } from './reader-session';
import { LostCountNote } from './lost-count-note';
import { ShellFeedback } from './shell-feedback';
import { useGuestLibrary } from '../_hooks/use-guest-library';
import { GuestFieldsContext } from '../_hooks/use-item-feed';
import { useListRefresh } from '../_hooks/use-list-refresh';
import { useLoadAsReader } from '../_hooks/use-load-as-reader';
import { GUEST_SOURCE } from '../_lib/guest-source';
import { LibrarySourceContext } from '../_lib/library-source';
import { ListRefreshContext } from '../_lib/list-refresh';
import { ReaderNavStoreProvider } from '../_lib/reader-nav-store';
import { READER_SECTIONS } from '../_lib/shell-sections';
import { LayoutActionsContext, ReadActionsContext } from '../_lib/shared-library';
import { UnreadCountContext } from '../_lib/unread-count';

interface GuestShellProps {
    lists: Promise<GuestLists>;
    sections: ShellView[];
    sources: SearchSource[];
    account: ReactNode;
    headerEnd: ReactNode;
    children: ReactNode;
}

type ShellRegions = Omit<GuestShellProps, 'lists'>;

export function GuestShell({ lists, ...regions }: GuestShellProps) {
    const initial = use(lists);
    // Made here, below the layout's reader-or-guest choice, so a reader's cache and this one never meet.
    const [client] = useState(() => {
        const created = createQueryClient({ isGuest: true });

        seedReaderCache(created, initial);

        if (initial.feeds)
            created.setQueryData(GUEST_FEEDS_KEY, initial.feeds);

        return created;
    });

    return (
        <QueryClientProvider client={client}>
            <LibrarySourceContext value={GUEST_SOURCE}>
                <FeedbackProvider>
                    <ReaderNavStoreProvider>
                        <GuestShellContent {...regions} />
                    </ReaderNavStoreProvider>
                </FeedbackProvider>
            </LibrarySourceContext>
        </QueryClientProvider>
    );
}

function GuestShellContent({ sections, sources, account, headerEnd, children }: ShellRegions) {
    const [fields, choose] = useGuestCategoryFields();
    const { readActions, layoutActions, unreadCount } = useGuestLibrary();
    const listRefresh = useListRefresh();
    const { data: categories } = useQuery(GUEST_SOURCE.categories);
    // Counts show once they're known: while they load the sidebar has none, and when they fail each row says "?".
    const { data: counts } = useQuery(GUEST_SOURCE.counts);
    const unreadOf = (id: string) => (counts ? (categories?.categories.find((category) => category.id === id)?.unread ?? 0) : undefined);
    const shellCategories = GUEST_CATEGORIES.map((category) => ({
        href: readerCategoryHref(category.id),
        name: category.name,
        // A CSS property the guest's color choice overrides, so a recolor needs no new list.
        color: guestCategoryColor(category),
        count: unreadOf(category.id),
    })) satisfies ShellCategory[];
    const homeCount = counts && categories ? categories.unreadTotal : undefined;
    const { data: feeds } = useQuery(guestFeedsQuery);
    const { show } = useFeedbackActions();

    // Once per shell mount, after the load from /signed-out: the same address now shows the catalogue, which could read
    // as lost feeds. Sky, not Lemon: this isn't a success. Strict Mode's second run finds the flag already taken.
    useEffect(() => {
        if (takeSignedOutFlag()) {
            show({
                tone: 'done',
                icon: 'sign-out',
                disc: 'var(--color-field-sky)',
                lead: 'Signed out',
                message: 'Sign in to see your feeds.',
                action: { label: 'Sign In', href: signInHref },
                windowMs: UNDO_WINDOW_MS,
            });
        }
    }, [show]);

    // The palette's feeds open their own pages once the feeds are known; until then the catalogue's names open categories.
    const feedSources = feeds?.feeds.map((feed) => {
        const category = findGuestCategory(feed.categoryId);

        return {
            href: readerFeedHref(feed.slug),
            name: feed.title,
            detail: category?.name ?? '',
            categoryHref: readerCategoryHref(feed.categoryId),
            color: category && guestCategoryColor(category),
            iconUrl: feed.iconUrl,
        };
    }) satisfies SearchSource[] | undefined;

    function rowMenu(shellCategory: ShellCategory) {
        const category = GUEST_CATEGORIES.find((entry) => readerCategoryHref(entry.id) === shellCategory.href);

        if (!category)
            return null;

        const fieldId = (fields[category.id] ?? NO_FIELD).id;

        return <CategoryRowMenu category={{ name: category.name, fieldId }} onRecolor={(chosen) => choose(category.id, chosen)} />;
    }

    return (
        <ReadActionsContext value={readActions}>
            <LayoutActionsContext value={layoutActions}>
                <UnreadCountContext value={unreadCount}>
                    <ListRefreshContext value={listRefresh}>
                        <GuestFieldsContext value={fields}>
                            <AppShell
                                homeHref={READER_HOME}
                                sections={sections}
                                tabRoom={READER_SECTIONS}
                                categories={shellCategories}
                                sources={feedSources ?? sources}
                                account={account}
                                headerEnd={headerEnd}
                                nav={<ShellCategoryList rowMenu={rowMenu} homeCount={homeCount} lostCounts={unreadCount.isLost && <LostCountNote className="mt-3 mr-2 mb-1.5" />} />}
                                feedback={<ShellFeedback />}
                            >
                                <GuestPage>{children}</GuestPage>
                            </AppShell>
                        </GuestFieldsContext>
                    </ListRefreshContext>
                </UnreadCountContext>
            </LayoutActionsContext>
        </ReadActionsContext>
    );
}

function GuestPage({ children }: { children: ReactNode }) {
    return useLoadAsReader() ? null : children;
}
