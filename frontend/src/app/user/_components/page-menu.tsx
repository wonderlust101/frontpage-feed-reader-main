'use client';

// The "⋯" on a list page's title row: the same actions as the page's row in the sidebar, through the shell's own flows
// (library, read actions, the sidebar's confirm dialogs), so the sidebar, Settings and the rows change together.

import { UNCATEGORIZED, type PinTarget } from '@frontpage/shared';
import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { RowActions, type RowAction } from '@/components/ui/row-actions';
import { markReadAction } from '@/components/app-shell/category-list/mark-read-action';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { categoriesQuery } from '@/features/categories/categories-query';
import { colorPanelAction, pinAction } from '@/features/categories/components/category-row-menu';
import { unreadFor } from '@/features/items/item-counts';
import type { ItemScope } from '@/features/items/items-query';
import { moveToCategoryAction } from '@/features/subscriptions/components/feed-row-menu';
import { READER_HOME, readerCategoryHref, readerFeedHref } from '@/lib/routes';
import { focusCategoryRow, focusFeedRows } from '../_lib/focus-category-row';
import { focusPageHeading } from '../_lib/focus-page-heading';
import { useReadActions, useScreenLibrary } from '../_lib/shared-library';
import { useSidebarStore } from '../_lib/sidebar-store';

interface PageMenuProps {
    scope: ItemScope;
    title: string;
    // After the page's own groups and before its danger item: the Layout group.
    extraGroups?: RowAction[][];
}

export function PageMenu({ scope, title, extraGroups = [] }: PageMenuProps) {
    const id = useId();
    const sidebar = useSidebarStore();
    const feedback = useFeedbackActions();
    const { markAllRead } = useReadActions();
    const library = useScreenLibrary({
        categories: (ids) => focusCategoryRow(...ids.map((categoryId) => readerCategoryHref(categoryId)), READER_HOME),
        feeds: (feeds) => focusFeedRows(feeds, sidebar.getState().expanded),
        home: () => focusCategoryRow(READER_HOME),
    });
    const { data: unread = 0 } = useQuery({ ...categoriesQuery, select: (list) => unreadFor(scope, list) });
    const [isConfirming, setIsConfirming] = useState(false);
    const { actions } = sidebar.getState();
    const category = scope.kind === 'category' ? library.categories.state.categories.find((entry) => entry.id === scope.id) : undefined;
    const feed = scope.kind === 'feed' ? library.subscriptions.state.subscriptions.find((entry) => entry.feedId === scope.id) : undefined;

    async function mark() {
        const marked = await markAllRead(scope, title, () => focusPageHeading({ href: window.location.pathname }));

        if (marked && (document.activeElement === null || document.activeElement === document.body))
            focusPageHeading({ href: window.location.pathname });
    }

    function togglePin(target: PinTarget, isPinned: boolean) {
        if (isPinned) {
            void library.pins.unpin([target]);
            feedback.announce(`Unpinned ${title}.`);
        } else {
            void library.pins.pin([target]).then((isDone) => isDone && feedback.announce(`Pinned ${title}.`));
        }
    }

    // Until the page has its own in-place rename, the sidebar's field is used (its category opened first, for a feed).
    function rename(href: string, group: 'categories' | 'feeds') {
        if (feed)
            actions.expand(readerCategoryHref(feed.categoryId ?? UNCATEGORIZED));

        actions.startRename(href, group, title);
    }

    const read = markReadAction(() => (scope.kind === 'all' ? setIsConfirming(true) : void mark()));
    const main: RowAction[] = [read];
    let danger: RowAction[] = [];

    if (category) {
        const target: PinTarget = { type: 'category', id: category.id };
        const isPinned = category.pinPosition !== null;

        main.push(
            pinAction(isPinned, () => togglePin(target, isPinned)),
            { kind: 'item', key: 'rename', icon: 'edit', label: 'Rename', onSelect: () => rename(readerCategoryHref(category.id), 'categories') },
            colorPanelAction({ name: category.name, fieldId: category.color ?? 'none' }, id, (fieldId) => void library.categories.recolor(category, fieldId === 'none' ? null : fieldId), feedback.announce),
        );
        danger = [{ kind: 'item', key: 'delete', icon: 'delete', label: 'Delete category…', tone: 'danger', opensDialog: true, onSelect: () => actions.confirmDelete(category) }];
    }

    if (feed) {
        const target: PinTarget = { type: 'feed', id: feed.id };
        const isPinned = feed.pinPosition !== null;

        main.push(
            pinAction(isPinned, () => togglePin(target, isPinned)),
            { kind: 'item', key: 'rename', icon: 'edit', label: 'Rename', onSelect: () => rename(readerFeedHref(feed.feedId), 'feeds') },
            moveToCategoryAction(library.destinations, feed.categoryId, (categoryId) => void library.subscriptions.move([feed], categoryId)),
        );
        danger = [{ kind: 'item', key: 'unsubscribe', icon: 'delete', label: 'Unsubscribe…', tone: 'danger', opensDialog: true, onSelect: () => actions.confirmUnsubscribe(feed) }];
    }

    return (
        <>
            <RowActions label={`Actions for ${title}`} sheetTitle={title} groups={[main, ...extraGroups, danger]} />
            {scope.kind === 'all' && (
                <ConfirmDialog
                    open={isConfirming}
                    title={`Mark all ${unread.toLocaleString()} articles as read?`}
                    confirmLabel="Mark as read"
                    tone="primary"
                    onConfirm={() => {
                        setIsConfirming(false);
                        void mark();
                    }}
                    onCancel={() => setIsConfirming(false)}
                >
                    Everything in every feed you follow.
                </ConfirmDialog>
            )}
        </>
    );
}
