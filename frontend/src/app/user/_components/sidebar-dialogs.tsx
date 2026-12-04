// The sidebar's two confirmations, Delete category and Unsubscribe, opened from a row's menu. On confirm the row goes at
// once (Undo is in the toast), and focus moves to the row beside it, or to All items.

import { usePathname, useRouter } from 'next/navigation';
import { useShallow } from 'zustand/react/shallow';
import { DeleteCategoriesDialog } from '@/features/categories/components/delete-categories-dialog';
import { UnsubscribeDialog } from '@/features/subscriptions/components/unsubscribe-dialog';
import { READER_HOME, readerCategoryHref, readerFeedHref } from '@/lib/routes';
import { focusCategoryRow } from '../_lib/focus-category-row';
import { useSidebar, useSidebarStore } from '../_lib/sidebar-store';
import type { ShellRows } from '../_lib/sidebar-rows';
import type { ReaderLibrary } from '../_hooks/use-reader-library';

export function SidebarDialogs({ library, rows }: { library: ReaderLibrary; rows: ShellRows }) {
    const router = useRouter();
    const pathname = usePathname();
    const store = library.categories;
    const { actions } = useSidebarStore().getState();
    const { deleting, unsubscribing } = useSidebar(useShallow((state) => ({ deleting: state.deleting, unsubscribing: state.unsubscribing })));

    function confirmUnsubscribe() {
        if (!unsubscribing)
            return;

        const feed = unsubscribing;

        actions.confirmUnsubscribe(null);

        // Its page would show a feed no longer followed.
        if (pathname === readerFeedHref(feed.feedId))
            router.push(READER_HOME);

        void library.subscriptions.unsubscribe([feed]);
        focusCategoryRow(READER_HOME);
    }

    function confirmDelete() {
        if (!deleting)
            return;

        const href = readerCategoryHref(deleting.id);
        // The next row on screen in its own group (the pins, or the categories in the sort), else the one before.
        const pinnedHrefs = new Set(rows.pinned.map((row) => row.href));
        const ownRows = rows.categories.filter((row) => !row.icon && !pinnedHrefs.has(row.href));
        const group = (deleting.pinPosition === null ? ownRows : rows.pinned).map((row) => row.href);
        const index = group.indexOf(href);
        const neighbor = group[index + 1] ?? group[index - 1];

        actions.confirmDelete(null);

        // Its page would show a category that no longer exists; home still lists its feeds' items.
        if (pathname === href)
            router.push(READER_HOME);

        void store.remove([deleting]);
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
