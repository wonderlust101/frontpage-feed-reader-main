// The sidebar's two confirmations, Delete category and Unsubscribe, opened from a row's menu. On confirm the row goes at
// once (Undo is in the toast), and focus moves to the row beside it, or to All Items.

import type { Route } from 'next';
import { usePathname, useRouter } from 'next/navigation';
import { useShallow } from 'zustand/react/shallow';
import { DeleteCategoriesDialog } from '@/features/categories/components/delete-categories-dialog';
import { UnsubscribeDialog } from '@/features/subscriptions/components/unsubscribe-dialog';
import { inTurn } from '@/lib/in-turn';
import { READER_HOME, readerCategoryHref, readerFeedHref } from '@/lib/routes';
import { focusCategoryRow } from '../_lib/focus-category-row';
import { followTurn } from '../_lib/follow-store';
import { useSidebar, useSidebarStore } from '../_lib/sidebar-store';
import type { ShellRows } from '../_lib/sidebar-rows';
import type { ReaderLibrary } from '../_hooks/use-reader-library';

export function SidebarDialogs({ library, rows }: { library: ReaderLibrary; rows: ShellRows }) {
    const router = useRouter();
    const pathname = usePathname();
    const store = library.categories;
    const { actions } = useSidebarStore().getState();
    const { deleting, unsubscribing } = useSidebar(useShallow((state) => ({ deleting: state.deleting, unsubscribing: state.unsubscribing })));

    // Undo brings the page back: the reader returns to it, unless they have moved on since (read when Undo lands).
    function returnTo(href: Route) {
        if (window.location.pathname === READER_HOME)
            router.push(href);
    }

    function confirmUnsubscribe() {
        if (!unsubscribing)
            return;

        const feed = unsubscribing;

        actions.confirmUnsubscribe(null);

        // Its page would show a feed no longer followed.
        const isOpen = pathname === readerFeedHref(feed.slug);

        if (isOpen)
            router.push(READER_HOME);

        // A Follow pressed on the feed meanwhile waits for this one: the other way round, it would be lost.
        void inTurn(followTurn(feed.feedId), () => library.subscriptions.unsubscribe([feed], isOpen ? returnTo : undefined));
        focusCategoryRow(READER_HOME);
    }

    function confirmDelete() {
        if (!deleting)
            return;

        const href = readerCategoryHref(deleting.slug);
        // The next row on screen in its own group (the pins, or the categories in the sort), else the one before.
        const pinnedHrefs = new Set(rows.pinned.map((row) => row.href));
        const ownRows = rows.categories.filter((row) => !row.icon && !pinnedHrefs.has(row.href));
        const group = (deleting.pinPosition === null ? ownRows : rows.pinned).map((row) => row.href);
        const index = group.indexOf(href);
        const neighbor = group[index + 1] ?? group[index - 1];

        actions.confirmDelete(null);

        // Its page would show a category that no longer exists; home still lists its feeds' items.
        const isOpen = pathname === href;

        if (isOpen)
            router.push(READER_HOME);

        void store.remove([deleting], isOpen ? returnTo : undefined);
        focusCategoryRow(...(neighbor ? [neighbor] : []), READER_HOME);
    }

    const deletingFeeds = library.subscriptions.state.subscriptions.filter((subscription) => deleting && subscription.categoryId === deleting.id).length;

    return (
        <>
            <DeleteCategoriesDialog
                names={deleting ? [deleting.name] : []}
                feedCount={deletingFeeds}
                onConfirm={confirmDelete}
                onCancel={() => actions.confirmDelete(null)}
            />
            <UnsubscribeDialog
                titles={unsubscribing ? [unsubscribing.title] : []}
                onConfirm={confirmUnsubscribe}
                onCancel={() => actions.confirmUnsubscribe(null)}
            />
        </>
    );
}
