'use client';

// The category navigation the desktop panel and the phone drawer share: All Items, pins, then the categories (a built-in
// Uncategorized first), which unfold to their feeds. The whole panel is one landmark; the README lists its keyboard model.

import type { Route } from 'next';
import { Fragment, use, useId, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { HOME_NAME } from '@/lib/home-name';
import { useRowMotion } from '@/lib/hooks/use-row-motion';
import { ArrangeKitContext, rowKey, type Arrange, type RowGroup } from '../arrange/arrange-kit';
import { BuiltInRow, EmptyPinned, GROUP_LABEL, GroupRow, Zone, type RowContext } from './category-list-rows';
import { useListKeys } from './hooks/use-list-keys';
import type { Entry } from './list-keys';
import { rowId, type ShellCategory } from '../nav-entries';
import { NavRow } from '../nav-row';
import { keepFocusInView, keepMenuKeyQuiet } from '../row-focus';
import { useShell } from '../shell-context';

// A row's "⋯", which may differ by where the row is (a pinned feed reorders among the pins; under its category it doesn't).
export type RowMenu = (category: ShellCategory, group: RowGroup) => ReactNode;

// The row being renamed in place: `editor` draws its field (asked for that row only), and `onStart` is what F2 on a row
// does.
export interface RowRename {
    editingKey: string | null;
    editor: (category: ShellCategory, group: RowGroup) => ReactNode;
    onStart: (category: ShellCategory, group: RowGroup) => void;
}

// The categories showing their feeds, and what → / ← or the chevron does.
export interface RowExpansion {
    expanded: ReadonlySet<string>;
    // A row's rowId.
    onToggle: (id: string) => void;
}

interface CategoryListProps {
    homeHref: Route;
    categories: ShellCategory[];
    // Pinned categories and feeds, in their order, above the categories under a "Pinned" label. A pinned category is
    // left out of the categories below, so it shows once; a pinned feed still shows under its category too.
    pinned?: ShellCategory[];
    currentHref: string | null;
    rowMenu?: RowMenu;
    // Names the list ("Categories" unless given).
    heading?: string;
    // Named for screen readers only: the reader's sidebar lets All Items lead.
    isHeadingHidden?: boolean;
    // New category, at the end of the Categories heading beside the sort; its form, under the heading.
    action?: ReactNode;
    form?: ReactNode;
    // In place of the empty text under the list (loading, failure, empty).
    notice?: ReactNode;
    // Under All Items, above the rows: their feeds didn't load. Where the first category's feeds would be, `missingFeeds`.
    alert?: ReactNode;
    missingFeeds?: ReactNode;
    // At the end of the Categories heading.
    sort?: ReactNode;
    // A note under the Categories label (the one-time touch tip on how to move a row).
    labelNote?: ReactNode;
    // All Items' unread count, drawn as the categories' are; none where there is no read state (a guest).
    homeCount?: number;
    // Under All Items when the unread counts didn't load; each row then says "?".
    lostCounts?: ReactNode;
    // Makes rows movable (Alt+↑/↓ and drag).
    arrange?: Arrange;
    rename?: RowRename;
    expansion?: RowExpansion;
}

// The list as the shell draws it: the data (home, categories, pins, the current place) from the shell's context.
export type ShellCategoryListProps = Omit<CategoryListProps, 'homeHref' | 'categories' | 'pinned' | 'currentHref'>;

const HOME_KEY = 'home';

// `currentHref` is the current category's href, or `homeHref` on the home page.
export function CategoryList(props: CategoryListProps) {
    const { homeHref, categories, pinned = [], currentHref, rowMenu, heading, isHeadingHidden = false } = props;
    const { action, form, notice, alert, missingFeeds, sort, labelNote, homeCount, lostCounts } = props;
    const { arrange, rename, expansion } = props;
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
    const canMovePins = Boolean(arrange?.pinned) && pinned.length > 1;
    const canMoveCategories = Boolean(arrange?.categories) && own.length > 1;
    // Under another sort the categories hold still: a drag picks nothing up (and leaves the link alone), and the sort menu
    // says why.
    const isCategoryMoveBlocked = Boolean(arrange) && !arrange?.categories;
    // Each feed's category row, so a pinned feed dragged onto a category is never offered its own.
    const homeOf = new Map(categories.flatMap((category) => (category.feeds ?? []).map((feed) => [feed.href, category.href] as const)));
    const isOpen = (category: ShellCategory) => Boolean(category.feeds?.length) && Boolean(expansion?.expanded.has(rowId(category)));
    const entries: Entry[] = [
        ...pinned.flatMap((row) => withFeeds('pinned', row)),
        ...builtIn.flatMap((row) => withFeeds('built-in', row)),
        ...own.flatMap((row) => withFeeds('categories', row)),
    ];
    const listed = [...pinned, ...builtIn, ...own];
    const hasFolders = builtIn.length + own.length > 0;

    // A row, then its feeds while it is unfolded (a category, pinned or not, or Uncategorized).
    function withFeeds(group: 'pinned' | 'built-in' | 'categories', row: ShellCategory): Entry[] {
        const feeds = isOpen(row) ? (row.feeds ?? []).map((feed) => ({ key: rowKey('feeds', rowId(feed)), group: 'feeds' as const, row: feed })) : [];

        return [{ key: rowKey(group, rowId(row)), group, row }, ...feeds];
    }
    // The rows a reader can land on; one being edited in place has no link.
    const reachable = entries.filter((entry) => entry.key !== rename?.editingKey);
    const reachableKeys = [HOME_KEY, ...reachable.map((entry) => entry.key)];
    const currentKey = currentHref === homeHref ? HOME_KEY : reachable.find((entry) => entry.row.href === currentHref)?.key;
    const tabStopKey = focusedKey && reachableKeys.includes(focusedKey) ? focusedKey : (currentKey ?? HOME_KEY);
    const isCountLost = Boolean(lostCounts);
    const context: RowContext = { isCountLost, currentKey, tabStopKey, onRowFocus: setFocusedKey, rowMenu, rename, onToggle: expansion?.onToggle, arrange };
    // With New category on it, the label shows whenever the reader has categories (pinned ones and Uncategorized
    // included), so creating one is always in the same place.
    const showsCategoriesLabel = action ? categories.length > 0 : hasFolders && (pinned.length > 0 || sort !== undefined);

    // Every row the data holds, folded feeds too, so a category unfolding doesn't read as its feeds arriving.
    const dataKeys = [
        ...pinned.map((row) => rowKey('pinned', rowId(row))),
        ...builtIn.map((row) => rowKey('built-in', rowId(row))),
        ...own.map((row) => rowKey('categories', rowId(row))),
        ...listed.flatMap((row) => (row.feeds ?? []).map((feed) => rowKey('feeds', rowId(feed)))),
    ];

    useRowMotion(listRef, dataKeys);

    // What the list's keys do, said only where they work: a reader's rows unfold, rename and move; a guest's menu holds only
    // the category's colour.
    const readerHint = 'Arrow keys move between rows; right and left show and hide a category’s feeds. Shift+F10 opens a row’s actions, F2 renames it, and Alt with up or down moves it.';
    const menuHint = rename ? readerHint : 'Arrow keys move between categories. Shift+F10 opens a category’s colors.';
    const hint = rowMenu ? menuHint : 'Arrow keys move between categories.';

    const onKeyDown = useListKeys({ listRef, entries, isOpen, arrange, canMovePins, canMoveCategories, onToggleExpanded: expansion?.onToggle });

    return (
        <nav
            ref={listRef}
            aria-labelledby={labelId}
            aria-describedby={hintId}
            data-category-list
            onKeyDown={onKeyDown}
            onContextMenu={keepMenuKeyQuiet}
            onFocus={keepFocusInView}
            // relative: a deleted row fades where it stood, laid over the list (useRowMotion).
            className="relative @container"
        >
            <p id={hintId} className="sr-only">
                {hint}
            </p>
            <div className={isHeadingHidden ? 'sr-only' : 'flex min-h-8 items-center pb-3 pl-3'}>
                <h2 id={labelId} className="font-display text-title leading-none font-bold tracking-[-0.02em]">
                    {heading ?? 'Categories'}
                </h2>
            </div>
            <Area arrange={arrange}>
                <ul className="flex flex-col gap-0.5">
                    <li>
                        <NavRow
                            href={homeHref}
                            label={HOME_NAME}
                            lead={<Icon name="all-items" size="text" className="-mx-px" />}
                            count={homeCount}
                            isCountLost={isCountLost}
                            color="var(--color-field-lemon)"
                            isCurrent={currentHref === homeHref}
                            isTabStop={tabStopKey === HOME_KEY}
                            onFocus={() => setFocusedKey(HOME_KEY)}
                        />
                    </li>
                    {lostCounts && <li>{lostCounts}</li>}
                    {/* With no heading under All Items (a guest's list), the groups' rule still parts it from the categories. */}
                    {pinned.length === 0 && hasFolders && !showsCategoriesLabel && <li aria-hidden="true" className="mt-3 mb-1.5 border-t border-edge" />}
                </ul>
                {alert}
                {pinned.length > 0 ? (
                    <Zone name="pin">
                        <div className={GROUP_LABEL}>
                            <h3 id={pinnedId}>Pinned</h3>
                        </div>
                        <Group group="pinned" keys={pinned.map((row) => rowKey('pinned', rowId(row)))}>
                            <ul aria-labelledby={pinnedId} className="flex flex-col gap-0.5">
                                {pinned.map((row) => (
                                    <GroupRow key={rowId(row)} group="pinned" row={row} isOpen={isOpen(row)} canMove={canMovePins} from={homeOf.get(row.href)} context={context} />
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
                                <h3 id={ownId}>Categories</h3>
                                {/* New category and the sort, together at the end; with large text on a phone they wrap to their own line,
                                    at the right as before. */}
                                {(action || sort) && (
                                    <span className="-mr-2 ml-auto flex items-center gap-1">
                                        {action}
                                        {sort}
                                    </span>
                                )}
                            </div>
                            {labelNote}
                            {form}
                        </>
                    )}
                    {hasFolders && (
                        <ul aria-labelledby={showsCategoriesLabel ? ownId : undefined} className="flex flex-col gap-0.5">
                            {/* Outside the sortable group, so the categories sort and move below it and no drop lands above it. */}
                            {builtIn.map((row) => (
                                <BuiltInRow key={rowId(row)} row={row} isOpen={isOpen(row)} context={context} />
                            ))}
                            <Group group="categories" keys={own.map((row) => rowKey('categories', rowId(row)))}>
                                {own.map((row, index) => (
                                    <Fragment key={rowId(row)}>
                                        <GroupRow group="categories" row={row} isOpen={isOpen(row)} canMove={canMoveCategories} isBlocked={isCategoryMoveBlocked} context={context} />
                                        {index === 0 && missingFeeds && <li aria-hidden="true">{missingFeeds}</li>}
                                    </Fragment>
                                ))}
                            </Group>
                        </ul>
                    )}
                </Zone>
            </Area>
            {notice ??
                (listed.length === 0 && (
                    <p className="mt-3 px-3 text-meta text-muted">Your categories line up here, colors and all, once you add feeds.</p>
                ))}
            {!showsCategoriesLabel && form}
        </nav>
    );
}

export function ShellCategoryList(props: ShellCategoryListProps) {
    const { homeHref, categories, pinned, place } = useShell();

    return <CategoryList {...props} homeHref={homeHref} categories={categories} pinned={pinned} currentHref={place.category} />;
}
