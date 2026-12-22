// What a sidebar row can do, from its ⋯ menu or by moving it (Alt+↑/↓, or a drag): recolor, rename, pin, reorder, file
// a feed, mark as read, delete or unsubscribe. The menus and the moves share the same reorder and pin steps.

import { UNCATEGORIZED, type PinTarget, type Subscription } from '@frontpage/shared';
import { rowKey, type Arrange, type RowGroup } from '@/components/app-shell/arrange/arrange-kit';
import type { RowMenu } from '@/components/app-shell/category-list/category-list';
import { rowId, type ShellCategory } from '@/components/app-shell/nav-entries';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { CategoryRowMenu } from '@/features/categories/components/category-row-menu';
import { movedOrder, type CategoryMove, type ReaderCategory } from '@/features/categories/reader-categories';
import { SORTED_BY, type SidebarSort } from '@/features/categories/sidebar-sort';
import { orderWithPinAt, pinKey, pinnedOrder } from '@/features/pins/pins';
import { FeedRowMenu } from '@/features/subscriptions/components/feed-row-menu';
import { READER_HOME, readerCategoryHref, SUBSCRIPTIONS_PAGE } from '@/lib/routes';
import { markArrangeTipSeen } from '../_lib/arrange-tip';
import { focusCategoryRow, focusFeedRows } from '../_lib/focus-category-row';
import { useSidebarStore } from '../_lib/sidebar-store';
import { sidebarDestinations, type ShellRows, type SidebarLookups } from '../_lib/sidebar-rows';
import type { ReaderLibrary } from './use-reader-library';

interface SidebarRowActionsOptions {
    library: ReaderLibrary;
    rows: ShellRows;
    lookups: SidebarLookups;
    sort: SidebarSort;
    // The touch tip on moving a row is still to show; read only as a row is picked up.
    isTipDue: boolean;
    changeSort: (next: SidebarSort) => void;
    showOnRow: (href: string, word: string, message: string, filed?: { id: string; categoryId: string | null }, undo?: () => void) => void;
    startRename: (row: ShellCategory, group: RowGroup) => void;
}

export function useSidebarRowActions(options: SidebarRowActionsOptions): { rowMenu: RowMenu; arrange: Arrange } {
    const { library, rows, lookups, sort, isTipDue, changeSort, showOnRow, startRename } = options;
    const store = library.categories;
    const feedback = useFeedbackActions();
    const sidebar = useSidebarStore();
    const { actions } = sidebar.getState();
    const pins = pinnedOrder(library.pinEntries);
    const pinKeys = pins.map(pinKey);
    const unpinnedCategories = store.state.categories.filter((category) => category.pinPosition === null);
    const destinations = sidebarDestinations(library.destinations, pins, rows.shownCategories);

    function focusFeeds(moved: Subscription[]) {
        focusFeedRows(moved, sidebar.getState().expanded);
    }

    // Uncategorized isn't a category the reader made, so it has no menu.
    function rowMenu(row: ShellCategory, group: RowGroup) {
        const category = lookups.category(row);
        const feed = category ? undefined : lookups.feed(row);

        if (category)
            return categoryMenu(category, row, group);

        return feed ? feedMenu(feed, row, group) : null;
    }

    // A pinned category moves among the pins; any other among the categories the list shows (pinned ones sit above),
    // and only in Your order: under another sort, Reorder › says so and offers the way back.
    function categoryMenu(category: ReaderCategory, row: ShellCategory, group: RowGroup) {
        const isPinned = category.pinPosition !== null;
        const target: PinTarget = { type: 'category', id: category.id };
        const index = unpinnedCategories.indexOf(category);
        const reorder = isPinned
            ? pinMoves(target, row)
            : sort === 'yours'
                ? { onMove: (move: CategoryMove) => moveCategory(category, move), first: index === 0, last: index === unpinnedCategories.length - 1 }
                : undefined;

        return (
            <CategoryRowMenu
                announce={feedback.announce}
                category={{ name: category.name, fieldId: category.color ?? 'none', isPinned }}
                onRecolor={(fieldId) => void store.recolor(category, fieldId === 'none' ? null : fieldId)}
                reorder={reorder}
                sortedBy={sortedBy}
                onTogglePin={() => togglePin(target, isPinned, category.name, () => focusCategoryRow(rowKey(isPinned ? 'categories' : 'pinned', rowId(row)), READER_HOME))}
                onRename={() => startRename(row, group)}
                onMarkAllRead={() => void library.markAllRead({ kind: 'category', id: category.id }, category.name)}
                unread={row.count}
                settingsHref={`${SUBSCRIPTIONS_PAGE}?view=feeds&category=${category.id}`}
                onDelete={() => actions.confirmDelete(category)}
            />
        );
    }

    // Among the pins, a feed reorders there; under its category it has no order of its own.
    function feedMenu(feed: Subscription, row: ShellCategory, group: RowGroup) {
        const target: PinTarget = { type: 'feed', id: feed.id };
        const isPinned = feed.pinPosition !== null;

        return (
            <FeedRowMenu
                place="sidebar"
                feed={{ title: feed.title, siteUrl: feed.siteUrl, categoryId: feed.categoryId, isPinned }}
                destinations={destinations}
                reorder={group === 'pinned' ? pinMoves(target, row) : undefined}
                onTogglePin={() =>
                    togglePin(target, isPinned, feed.title, () =>
                        isPinned ? focusFeeds([{ ...feed, pinPosition: null }]) : focusCategoryRow(rowKey('pinned', rowId(row)), READER_HOME))}
                onRename={() => startRename(row, group)}
                onMove={(categoryId) => fileFeed(feed, categoryId)}
                onMarkAllRead={() => void library.markAllRead({ kind: 'feed', id: feed.feedId }, feed.title)}
                unread={row.count}
                settingsHref={`${SUBSCRIPTIONS_PAGE}?view=feeds&category=${feed.categoryId ?? UNCATEGORIZED}`}
                onUnsubscribe={() => actions.confirmUnsubscribe(feed)}
            />
        );
    }

    // Reorder › on a pinned row: the whole pinned order is sent, as the server takes it.
    function pinMoves(target: PinTarget, row: ShellCategory) {
        const key = pinKey(target);
        const index = pinKeys.indexOf(key);
        const byKey = new Map(pins.map((pin) => [pinKey(pin), { type: pin.type, id: pin.id }]));
        const targets = (keys: string[]) => keys.flatMap((entry) => byKey.get(entry) ?? []);

        function onMove(move: CategoryMove | number) {
            const order = movedOrder(pinKeys, key, move);

            if (order === pinKeys) {
                announceStill(row.name, move);

                return;
            }

            void library.pins.reorder(targets(order));
            announceMove(row.name, order.indexOf(key) + 1, order.length);
        }

        return { onMove, first: index === 0, last: index === pinKeys.length - 1 };
    }

    function moveCategory(category: ReaderCategory, move: CategoryMove | number) {
        const among = new Set(unpinnedCategories.map((entry) => entry.id));
        const moved = store.move(category, move, among);

        if (!moved) {
            announceStill(category.name, move);

            return;
        }

        const shown = moved.filter((id) => among.has(id));

        announceMove(category.name, shown.indexOf(category.id) + 1, shown.length);
    }

    // A reorder shows itself (the row moves, and focus or the pointer goes with it), so it has no toast, which a run of
    // Alt presses would only stack; a screen reader hears where the row went. Moving it back is the undo.
    function announceMove(name: string, place: number, count: number) {
        feedback.announce(`${name} moved to place ${place} of ${count}.`);
    }

    // Alt+↑ on the first row (or ↓ on the last) goes nowhere; a screen reader hears why nothing changed.
    function announceStill(name: string, move: CategoryMove | number) {
        if (typeof move === 'string')
            feedback.announce(`${name} is already ${move === 'up' || move === 'top' ? 'first' : 'last'}.`);
    }

    // Under Most unread or A–Z the categories aren't the reader's to arrange; this says why, with the way back.
    const sortedBy = sort === 'yours' ? undefined : { label: SORTED_BY[sort], onSwitch: () => changeSort('yours') };

    // Alt+↑/↓ and drags, through the same moves as Reorder ›; a feed dropped on a category moves there, with Undo.
    const arrange: Arrange = {
        pinned: true,
        categories: sort === 'yours',
        // The touch tip goes once a row is picked up: by the drop, the rows are where they will stay.
        onPickUp: () => {
            if (!isTipDue)
                return false;

            markArrangeTipSeen();

            return true;
        },
        onMove: (row, group, to) => {
            markArrangeTipSeen();

            const category = lookups.category(row);
            const target = lookups.pinTarget(row);

            if (group === 'pinned' && target)
                pinMoves(target, row).onMove(to);
            else if (group === 'categories' && category)
                moveCategory(category, to);
        },
        onDropFeed: (row, onto) => {
            markArrangeTipSeen();

            const feed = lookups.feed(row);
            const categoryId = onto.href === readerCategoryHref(UNCATEGORIZED) ? null : (lookups.category(onto)?.id ?? undefined);

            if (feed && categoryId !== undefined && feed.categoryId !== categoryId) {
                // No toast: the row it landed on (whose category may be folded) offers Undo once the move is saved.
                void library.subscriptions.file([feed], categoryId).then((undo) => {
                    if (undo)
                        showOnRow(rowId(onto), 'Filed', `Filed ${row.name} under ${onto.name}. Undo, or Ctrl+Z.`, { id: feed.id, categoryId }, undo);
                });
                focusFeeds([{ ...feed, categoryId }]);
            }
        },
        onPin: (row, index) => {
            markArrangeTipSeen();

            const target = lookups.pinTarget(row);

            if (!target)
                return;

            focusCategoryRow(row.href, READER_HOME);
            // Its place among the pins is set once the pin is saved, and that move takes focus from the row: it goes back,
            // unless the reader has gone on to something else.
            void pinAt(target, row.name, index).then(() =>
                requestAnimationFrame(() => {
                    if (document.activeElement === document.body)
                        focusCategoryRow(row.href, READER_HOME);
                }));
        },
        onUnpin: (row) => {
            markArrangeTipSeen();

            const target = lookups.pinTarget(row);

            if (!target)
                return;

            void library.pins.unpin([target]);
            feedback.announce(`Unpinned ${row.name}.`);

            const feed = target.type === 'feed' ? lookups.feed(row) : undefined;

            if (feed)
                focusFeeds([{ ...feed, pinPosition: null }]);
            else
                focusCategoryRow(rowKey('categories', rowId(row)), READER_HOME);
        },
    };

    // Move to category › from the menu: the feed's row leaves its place, so focus goes where it went (its row there, or
    // the category's when folded). A drop, a pin or an unpin by drag does the same: the dragged row had focus, and the
    // row it was is gone.
    function fileFeed(feed: Subscription, categoryId: string | null) {
        void library.subscriptions.move([feed], categoryId);
        focusFeeds([{ ...feed, categoryId }]);
    }

    // A row dragged into Pinned: pinned (after the last pin), then moved to the place it was dropped at, once the pin is
    // saved, since the server takes a reorder only of the pins it has. A feed already pinned (its copy under its category)
    // only moves. `index` counts the pins as drawn, its own pin included.
    async function pinAt(target: PinTarget, name: string, index: number) {
        const key = pinKey(target);
        const isPinned = pinKeys.includes(key);
        const order = orderWithPinAt(pinKeys, key, index);
        const afterPin = isPinned ? pinKeys : [...pinKeys, key];
        const byKey = new Map([...pins.map((pin): [string, PinTarget] => [pinKey(pin), { type: pin.type, id: pin.id }]), [key, target]]);

        if (!isPinned && !(await library.pins.pin([target])))
            return;

        if (order.some((entry, place) => entry !== afterPin[place]))
            void library.pins.reorder(order.flatMap((entry) => byKey.get(entry) ?? []));

        feedback.announce(`Pinned ${name} at place ${order.indexOf(key) + 1} of ${order.length}.`);
    }

    // The row changes group (Pinned or Categories), so focus follows it there; an unpinned feed without a row under an
    // open category goes to All items.
    // Said as a drag's pin and unpin are; a pin is said once it holds (Pinned may be full).
    // `focus`: where focus goes once the row has changed group (a feed unpinned goes to its row, or its category's).
    function togglePin(target: PinTarget, isPinned: boolean, name: string, focus: () => void) {
        if (isPinned) {
            void library.pins.unpin([target]);
            feedback.announce(`Unpinned ${name}.`);
        } else {
            void library.pins.pin([target]).then((isDone) => isDone && feedback.announce(`Pinned ${name}.`));
        }

        focus();
    }

    return { rowMenu, arrange };
}
