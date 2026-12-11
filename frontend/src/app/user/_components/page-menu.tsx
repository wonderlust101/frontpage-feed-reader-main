'use client';

// The "⋯" on a list page's title row: the page row's sidebar actions bar Mark all as read (the header's button, just below),
// through the shell's own flows (library, the sidebar's confirm dialogs), so the sidebar, Settings and the rows change together.

import type { PinTarget } from '@frontpage/shared';
import { useId } from 'react';
import { RowActions, type RowAction } from '@/components/ui/row-actions';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { colorPanelAction, pinAction } from '@/features/categories/components/category-row-menu';
import type { ItemScope } from '@/features/items/items-query';
import { moveToCategoryAction } from '@/features/subscriptions/components/feed-row-menu';
import { READER_HOME, readerCategoryHref } from '@/lib/routes';
import { focusCategoryRow, focusFeedRows } from '../_lib/focus-category-row';
import { useScreenLibrary } from '../_lib/shared-library';
import { useSidebarStore } from '../_lib/sidebar-store';

interface PageMenuProps {
    scope: ItemScope;
    title: string;
    // A category's or feed's Rename: the header turns its title into a field.
    onRename: () => void;
    // After the page's own groups and before its danger item: the Layout group.
    extraGroups?: RowAction[][];
}

export function PageMenu({ scope, title, onRename, extraGroups = [] }: PageMenuProps) {
    const id = useId();
    const sidebar = useSidebarStore();
    const feedback = useFeedbackActions();
    const library = useScreenLibrary({
        categories: (ids) => focusCategoryRow(...ids.map((categoryId) => readerCategoryHref(categoryId)), READER_HOME),
        feeds: (feeds) => focusFeedRows(feeds, sidebar.getState().expanded),
        home: () => focusCategoryRow(READER_HOME),
    });
    const { actions } = sidebar.getState();
    const category = scope.kind === 'category' ? library.categories.state.categories.find((entry) => entry.id === scope.id) : undefined;
    const feed = scope.kind === 'feed' ? library.subscriptions.state.subscriptions.find((entry) => entry.feedId === scope.id) : undefined;

    function togglePin(target: PinTarget, isPinned: boolean) {
        if (isPinned) {
            void library.pins.unpin([target]);
            feedback.announce(`Unpinned ${title}.`);
        } else {
            void library.pins.pin([target]).then((isDone) => isDone && feedback.announce(`Pinned ${title}.`));
        }
    }

    const main: RowAction[] = [];
    let danger: RowAction[] = [];

    if (category) {
        const target: PinTarget = { type: 'category', id: category.id };
        const isPinned = category.pinPosition !== null;

        main.push(
            pinAction(isPinned, () => togglePin(target, isPinned)),
            { kind: 'item', key: 'rename', icon: 'edit', label: 'Rename', onSelect: onRename },
            colorPanelAction({ name: category.name, fieldId: category.color ?? 'none' }, id, (fieldId) => void library.categories.recolor(category, fieldId === 'none' ? null : fieldId), feedback.announce),
        );
        danger = [{ kind: 'item', key: 'delete', icon: 'delete', label: 'Delete category…', tone: 'danger', opensDialog: true, onSelect: () => actions.confirmDelete(category) }];
    }

    if (feed) {
        const target: PinTarget = { type: 'feed', id: feed.id };
        const isPinned = feed.pinPosition !== null;

        main.push(
            pinAction(isPinned, () => togglePin(target, isPinned)),
            { kind: 'item', key: 'rename', icon: 'edit', label: 'Rename', onSelect: onRename },
            moveToCategoryAction(library.destinations, feed.categoryId, (categoryId) => void library.subscriptions.move([feed], categoryId)),
        );
        danger = [{ kind: 'item', key: 'unsubscribe', icon: 'delete', label: 'Unsubscribe…', tone: 'danger', opensDialog: true, onSelect: () => actions.confirmUnsubscribe(feed) }];
    }

    const groups = [main, ...extraGroups, danger].filter((group) => group.length > 0);

    // All items and Uncategorized have only their layout; a page with nothing to offer has no "⋯".
    return groups.length > 0 && <RowActions label={`Actions for ${title}`} sheetTitle={title} groups={groups} />;
}
