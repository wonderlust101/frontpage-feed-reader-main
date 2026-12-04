'use client';

// The category navigation the desktop panel and the phone drawer share: All items, built-in rows, pins, then the
// categories, which unfold to their feeds. The whole panel is one landmark; the README lists its keyboard model.

import type { Route } from 'next';
import { use, useId, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { ArrangeKitContext, rowKey, type Arrange, type RowGroup } from '../arrange/arrange-kit';
import { BuiltInRow, CaughtUp, EmptyPinned, GROUP_LABEL, GroupRow, Zone, type RowContext } from './category-list-rows';
import { useListKeys } from './hooks/use-list-keys';
import type { Entry } from './list-keys';
import { VIEW_COLOR, type ShellCategory } from '../nav-entries';
import { NavRow } from '../nav-row';
import { keepFocusInView, keepMenuKeyQuiet } from '../row-focus';

// A row's "⋯", which may differ by where the row is (a pinned feed reorders among the pins; under its category it doesn't).
export type RowMenu = (category: ShellCategory, group: RowGroup) => ReactNode;

// `heading` names the panel ("Categories" unless given); `action` (New category) sits beside the Categories label and
// `form` under it, at the top of the categories (after the empty state while there are none); `notice` replaces
// the default empty text under the list (loading, failure, empty). `rowEditor` draws the row being edited in place, the
// one whose row key is `editingKey` (it is asked for no other), and `onRowRename` is what F2 on a row does.
// `hasItems: false` holds back "All caught up" from a reader with nothing to read yet. `expanded` holds the categories
// showing their feeds; `sort` sits at the end of the Categories label; `arrange` makes rows movable (Alt+↑/↓ and drag).
// `menuRevision` changes whenever a row's menu or rename could (see Row); without it a row compares `rowMenu` and
// `onRowRename` themselves.
export interface PanelSlots {
    heading?: string;
    action?: ReactNode;
    form?: ReactNode;
    notice?: ReactNode;
    rowEditor?: (category: ShellCategory, group: RowGroup) => ReactNode;
    editingKey?: string | null;
    onRowRename?: (category: ShellCategory, group: RowGroup) => void;
    hasItems?: boolean;
    expanded?: ReadonlySet<string>;
    onToggleExpanded?: (href: string) => void;
    sort?: ReactNode;
    // A note under the Categories label (the one-time touch tip on how to move a row).
    labelNote?: ReactNode;
    arrange?: Arrange;
    menuRevision?: unknown;
}

interface CategoryListProps {
    homeHref: Route;
    categories: ShellCategory[];
    // Pinned categories and feeds, in their order, above the categories under a "Pinned" label. A pinned category is
    // left out of the categories below, so it shows once; a pinned feed still shows under its category too.
    pinned?: ShellCategory[];
    currentHref: string | null;
    rowMenu?: RowMenu;
    panel?: PanelSlots;
}

const HOME_KEY = 'home';

// `currentHref` is the current category's href, or `homeHref` on the home page.
export function CategoryList({ homeHref, categories, pinned = [], currentHref, rowMenu, panel }: CategoryListProps) {
    const labelId = useId();
    const hintId = useId();
    const pinnedId = useId();
    const ownId = useId();
    const listRef = useRef<HTMLElement>(null);
    const { Area, Group } = use(ArrangeKitContext);
    const [focusedKey, setFocusedKey] = useState<string | null>(null);
    const pinnedHrefs = new Set(pinned.map((entry) => entry.href));
    const builtIn = categories.filter((category) => category.icon);
    const own = categories.filter((category) => !category.icon && !pinnedHrefs.has(category.href));
    const arrange = panel?.arrange;
    const canMovePins = Boolean(arrange?.pinned) && pinned.length > 1;
    const canMoveCategories = Boolean(arrange?.categories) && own.length > 1;
    // Under another sort the categories hold still: a drag picks nothing up (and leaves the link alone), and the sort menu
    // says why.
    const isCategoryMoveBlocked = Boolean(arrange) && !arrange?.categories;
    // Each feed's category row, so a pinned feed dragged onto a category is never offered its own.
    const homeOf = new Map(categories.flatMap((category) => (category.feeds ?? []).map((feed) => [feed.href, category.href] as const)));
    const isOpen = (category: ShellCategory) => Boolean(category.feeds?.length) && Boolean(panel?.expanded?.has(category.href));
    const entries: Entry[] = [
        ...builtIn.map((row) => ({ key: rowKey('built-in', row.href), group: 'built-in' as const, row })),
        ...pinned.flatMap((row) => withFeeds('pinned', row)),
        ...own.flatMap((row) => withFeeds('categories', row)),
    ];
    const listed = [...builtIn, ...pinned, ...own];

    // A row, then its feeds while it is unfolded (a category, pinned or not).
    function withFeeds(group: 'pinned' | 'categories', row: ShellCategory): Entry[] {
        const feeds = isOpen(row) ? (row.feeds ?? []).map((feed) => ({ key: rowKey('feeds', feed.href), group: 'feeds' as const, row: feed })) : [];

        return [{ key: rowKey(group, row.href), group, row }, ...feeds];
    }
    const isCaughtUp = (panel?.hasItems ?? true) && listed.length > 0 && listed.every((category) => category.count === 0);
    // The rows a reader can land on; one being edited in place has no link.
    const reachable = entries.filter((entry) => entry.key !== panel?.editingKey);
    const reachableKeys = [HOME_KEY, ...reachable.map((entry) => entry.key)];
    const currentKey = currentHref === homeHref ? HOME_KEY : reachable.find((entry) => entry.row.href === currentHref)?.key;
    const tabStopKey = focusedKey && reachableKeys.includes(focusedKey) ? focusedKey : (currentKey ?? HOME_KEY);
    const context: RowContext = { currentKey, tabStopKey, onRowFocus: setFocusedKey, rowMenu, panel };
    // With New category on it, the label shows whenever the reader has categories (pinned ones included), so creating
    // one is always in the same place.
    const hasCategories = categories.some((category) => !category.icon);
    const showsCategoriesLabel = panel?.action ? hasCategories : own.length > 0 && (pinned.length > 0 || panel?.sort !== undefined);

    const onKeyDown = useListKeys({ listRef, entries, isOpen, arrange, canMovePins, canMoveCategories, onToggleExpanded: panel?.onToggleExpanded });

    return (
        <nav
            ref={listRef}
            aria-labelledby={labelId}
            aria-describedby={hintId}
            data-category-list
            onKeyDown={onKeyDown}
            onContextMenu={keepMenuKeyQuiet}
            onFocus={keepFocusInView}
            className="@container"
        >
            <p id={hintId} className="sr-only">
                {rowMenu
                    ? 'Arrow keys move between rows; right and left show and hide a category’s feeds. Shift+F10 opens a row’s actions, F2 renames it, and Alt with up or down moves it.'
                    : 'Arrow keys move between categories.'}
            </p>
            <div className="flex min-h-8 items-center pb-3 pl-3">
                <h2 id={labelId} className="font-display text-title leading-none font-bold tracking-[-0.02em]">
                    {panel?.heading ?? 'Categories'}
                </h2>
            </div>
            <Area arrange={arrange}>
                <ul className="flex flex-col gap-0.5">
                    <li>
                        <NavRow
                            href={homeHref}
                            label="All items"
                            lead={<Icon name="all-items" className="-mx-px" />}
                            color={VIEW_COLOR}
                            isCurrent={currentHref === homeHref}
                            isTabStop={tabStopKey === HOME_KEY}
                            onFocus={() => setFocusedKey(HOME_KEY)}
                        />
                    </li>
                    {builtIn.map((row) => (
                        <BuiltInRow key={row.href} row={row} context={context} />
                    ))}
                    {pinned.length === 0 && own.length > 0 && !showsCategoriesLabel && <li aria-hidden="true" className="mx-3 my-1.5 border-t border-rule-soft" />}
                </ul>
                {pinned.length > 0 ? (
                    <Zone name="pin">
                        <div className={GROUP_LABEL}>
                            <h3 id={pinnedId}>Pinned</h3>
                        </div>
                        <Group group="pinned" keys={pinned.map((row) => rowKey('pinned', row.href))}>
                            <ul aria-labelledby={pinnedId} className="flex flex-col gap-0.5">
                                {pinned.map((row) => (
                                    <GroupRow key={row.href} group="pinned" row={row} isOpen={isOpen(row)} canMove={canMovePins} from={homeOf.get(row.href)} context={context} />
                                ))}
                            </ul>
                        </Group>
                    </Zone>
                ) : (
                    <EmptyPinned />
                )}
                <Zone name="unpin">
                    {showsCategoriesLabel && (
                        <>
                            <div className={GROUP_LABEL}>
                                <span className="flex items-center gap-1">
                                    <h3 id={ownId}>Categories</h3>
                                    {panel?.action}
                                </span>
                                {/* With large text on a phone the sort wraps to its own line, at the right as before. */}
                                {panel?.sort && <span className="ml-auto">{panel.sort}</span>}
                            </div>
                            {panel?.labelNote}
                            {panel?.form}
                        </>
                    )}
                    {own.length > 0 && (
                        <Group group="categories" keys={own.map((row) => rowKey('categories', row.href))}>
                            <ul aria-labelledby={showsCategoriesLabel ? ownId : undefined} className="flex flex-col gap-0.5">
                                {own.map((row) => (
                                    <GroupRow key={row.href} group="categories" row={row} isOpen={isOpen(row)} canMove={canMoveCategories} isBlocked={isCategoryMoveBlocked} context={context} />
                                ))}
                            </ul>
                        </Group>
                    )}
                </Zone>
            </Area>
            {panel?.notice ??
                (listed.length === 0 && (
                    <p className="mt-3 px-3 text-meta text-muted">Your categories line up here, colors and all, once you add feeds.</p>
                ))}
            {!showsCategoriesLabel && panel?.form}
            {isCaughtUp && <CaughtUp />}
        </nav>
    );
}
