'use client';

// The category navigation shared by the desktop panel and the phone drawer. "All items" is a permanent view, not a
// category: a neutral icon in the dot's place, marked in Lemon (Frontpage's own field) when current. Built-in entries
// (with an icon) come next; then the reader's pins, then their categories, each of which unfolds (its chevron) to its
// feeds. The whole panel is the navigation landmark, its heading, + New and inline form included, so nothing in it sits
// outside a landmark.
// The rows are one tab stop: Tab enters on the current row (or the last one focused); the arrow keys, Home and End move
// between rows; → and ← show and hide a category's feeds (← from a feed goes up to its category); Shift+F10 or the Menu
// key opens a row's "⋯" (which has no tab stop of its own); F2 renames it; Alt+↑/↓ moves a pin or a category. The same
// moves are a drag from a row's grip, where the shell provides it (arrange-kit).

import { use, useId, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { VIEW_COLOR, type ShellCategory } from './nav-entries';
import { FeedTile, FieldDot, NavRow, type RowInset } from './nav-row';
import { ArrangeKitContext, rowKey, type Arrange, type ArrangeGroup } from './arrange-kit';

export type RowGroup = ArrangeGroup | 'built-in';

// A row's "⋯", which may differ by where the row is (a pinned feed reorders among the pins; under its category it doesn't).
export type RowMenu = (category: ShellCategory, group: RowGroup) => ReactNode;

// `heading` names the panel ("Categories" unless given); `action` sits beside it and `form` under it; `notice` replaces
// the default empty text under the list (loading, failure, empty). `rowEditor` replaces a row while it is edited in
// place, and `onRowRename` is what F2 on a row does. `hasItems: false` holds back "All caught up" from a reader with
// nothing to read yet. `expanded` holds the categories showing their feeds; `sort` sits at the end of the Categories
// label; `arrange` makes rows movable (Alt+↑/↓ and drag).
export type PanelSlots = {
    heading?: string;
    action?: ReactNode;
    form?: ReactNode;
    notice?: ReactNode;
    rowEditor?: (category: ShellCategory, group: RowGroup) => ReactNode;
    onRowRename?: (category: ShellCategory, group: RowGroup) => void;
    hasItems?: boolean;
    expanded?: ReadonlySet<string>;
    onToggleExpanded?: (href: string) => void;
    sort?: ReactNode;
    arrange?: Arrange;
};

type CategoryListProps = {
    homeHref: string;
    categories: ShellCategory[];
    // Pinned categories and feeds, in their order, above the categories under a "Pinned" label. A pinned category is
    // left out of the categories below, so it shows once; a pinned feed still shows under its category too.
    pinned?: ShellCategory[];
    currentHref: string | null;
    rowMenu?: RowMenu;
    panel?: PanelSlots;
};

type Entry = { key: string; group: RowGroup; row: ShellCategory };

// What every row needs from the list.
type RowContext = {
    currentHref: string | null;
    tabStopKey: string;
    onRowFocus: (key: string) => void;
    rowMenu?: RowMenu;
    panel?: PanelSlots;
};

const HOME_KEY = 'home';

const MOVE_KEYS = 'Alt+ArrowUp Alt+ArrowDown';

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
    const isOpen = (category: ShellCategory) => Boolean(category.feeds?.length) && Boolean(panel?.expanded?.has(category.href));
    const entries: Entry[] = [
        ...builtIn.map((row) => ({ key: rowKey('built-in', row.href), group: 'built-in' as const, row })),
        ...pinned.map((row) => ({ key: rowKey('pinned', row.href), group: 'pinned' as const, row })),
        ...own.flatMap((row) => [
            { key: rowKey('categories', row.href), group: 'categories' as const, row },
            ...(isOpen(row) ? (row.feeds ?? []).map((feed) => ({ key: rowKey('feeds', feed.href), group: 'feeds' as const, row: feed })) : []),
        ]),
    ];
    const listed = [...builtIn, ...pinned, ...own];
    const isCaughtUp = (panel?.hasItems ?? true) && listed.length > 0 && listed.every((category) => category.count === 0);
    // The rows a reader can land on; one being edited in place has no link.
    const reachable = entries.filter((entry) => !panel?.rowEditor?.(entry.row, entry.group));
    const reachableKeys = [HOME_KEY, ...reachable.map((entry) => entry.key)];
    const currentKey = currentHref === homeHref ? HOME_KEY : reachable.find((entry) => entry.row.href === currentHref)?.key;
    const tabStopKey = focusedKey && reachableKeys.includes(focusedKey) ? focusedKey : (currentKey ?? HOME_KEY);
    const context: RowContext = { currentHref, tabStopKey, onRowFocus: setFocusedKey, rowMenu, panel };
    const showsCategoriesLabel = own.length > 0 && (pinned.length > 0 || panel?.sort !== undefined);

    // After a move the row is drawn in its new place, a frame or two later; focus follows it there.
    function focusRow(key: string, frames = 10) {
        const link = listRef.current?.querySelector<HTMLElement>(`[data-row-key="${CSS.escape(key)}"] ${ROW_LINK}`);

        if (link) {
            link.focus();

            return;
        }

        if (frames > 0)
            requestAnimationFrame(() => focusRow(key, frames - 1));
    }

    function onKeyDown(event: KeyboardEvent<HTMLElement>) {
        const link = event.target instanceof HTMLElement ? event.target.closest<HTMLAnchorElement>(ROW_LINK) : null;
        const item = link?.closest<HTMLElement>('[data-row-key]');
        const entry = entries.find((candidate) => candidate.key === item?.dataset.rowKey);

        if (!link)
            return;

        if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
            event.preventDefault();
            link.parentElement?.querySelector<HTMLButtonElement>('[popovertarget]')?.click();

            return;
        }

        if (entry && event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
            const movable = (entry.group === 'pinned' && canMovePins) || (entry.group === 'categories' && canMoveCategories);

            if (movable && arrange && (entry.group === 'pinned' || entry.group === 'categories')) {
                event.preventDefault();
                arrange.onMove(entry.row, entry.group, event.key === 'ArrowUp' ? 'up' : 'down');
                requestAnimationFrame(() => focusRow(entry.key));
            }

            return;
        }

        if (entry && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
            event.preventDefault();
            moveInTree(entry, event.key === 'ArrowRight');

            return;
        }

        const links = Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>(ROW_LINK));
        const index = links.indexOf(link);
        const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: links.length - 1 }[event.key];

        if (next === undefined || next < 0 || next >= links.length)
            return;

        event.preventDefault();
        links[next]?.focus();
    }

    // → shows a category's feeds, then goes to the first; ← hides them, or from a feed goes up to its category.
    function moveInTree(entry: Entry, isRight: boolean) {
        if (entry.group === 'feeds') {
            if (!isRight) {
                const parent = own.find((category) => category.feeds?.some((feed) => feed.href === entry.row.href));

                if (parent)
                    focusRow(rowKey('categories', parent.href));
            }

            return;
        }

        if (entry.group !== 'categories' || !entry.row.feeds?.length)
            return;

        if (isRight && isOpen(entry.row)) {
            const first = entry.row.feeds[0];

            if (first)
                focusRow(rowKey('feeds', first.href));
        } else if (isRight !== isOpen(entry.row)) {
            panel?.onToggleExpanded?.(entry.row.href);
        }
    }

    return (
        <nav ref={listRef} aria-labelledby={labelId} aria-describedby={hintId} data-category-list onKeyDown={onKeyDown} onContextMenu={keepMenuKeyQuiet}>
            <p id={hintId} className="sr-only">
                {rowMenu
                    ? 'Arrow keys move between rows; right and left show and hide a category’s feeds. Shift+F10 opens a row’s actions, F2 renames it, and Alt with up or down moves it.'
                    : 'Arrow keys move between categories.'}
            </p>
            <div className="flex items-center justify-between gap-2 pb-3 pl-3">
                <h2 id={labelId} className="font-display text-title leading-none font-bold tracking-[-0.02em]">
                    {panel?.heading ?? 'Categories'}
                </h2>
                {panel?.action}
            </div>
            {panel?.form}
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
                {pinned.length > 0 && (
                    <>
                        <div className={GROUP_LABEL}>
                            <h3 id={pinnedId}>Pinned</h3>
                            {canMovePins && (
                                <span aria-hidden="true" className="pointer-coarse:hidden">
                                    drag to arrange
                                </span>
                            )}
                        </div>
                        <Group group="pinned" keys={pinned.map((row) => rowKey('pinned', row.href))}>
                            <ul aria-labelledby={pinnedId} className="flex flex-col gap-0.5">
                                {pinned.map((row) => (
                                    <PinnedRow key={row.href} row={row} canMove={canMovePins} context={context} />
                                ))}
                            </ul>
                        </Group>
                    </>
                )}
                {own.length > 0 && (
                    <>
                        {showsCategoriesLabel && (
                            <div className={GROUP_LABEL}>
                                <h3 id={ownId}>Categories</h3>
                                {panel?.sort}
                            </div>
                        )}
                        <Group group="categories" keys={own.map((row) => rowKey('categories', row.href))}>
                            <ul aria-labelledby={showsCategoriesLabel ? ownId : undefined} className="flex flex-col gap-0.5">
                                {own.map((row) => (
                                    <CategoryRow key={row.href} row={row} isOpen={isOpen(row)} canMove={canMoveCategories} context={context} />
                                ))}
                            </ul>
                        </Group>
                    </>
                )}
            </Area>
            {panel?.notice ??
                (listed.length === 0 && (
                    <p className="mt-3 px-3 text-meta text-muted">Your categories line up here, colors and all, once you add feeds.</p>
                ))}
            {isCaughtUp && <p className="mt-3 px-3 text-meta text-muted">All caught up. Go stretch your legs.</p>}
        </nav>
    );
}

// Uncategorized: no menu and no move, but a feed can be dropped on it.
function BuiltInRow({ row, context }: { row: ShellCategory; context: RowContext }) {
    const { attach, isDropTarget } = use(ArrangeKitContext).useDropRow(row);

    return (
        <li ref={attach} data-row-key={rowKey('built-in', row.href)}>
            <Row row={row} group="built-in" inset="row" context={context} isDropTarget={isDropTarget} />
        </li>
    );
}

function PinnedRow({ row, canMove, context }: { row: ShellCategory; canMove: boolean; context: RowContext }) {
    const { attach, style, grip, isDropTarget, isDragSource } = use(ArrangeKitContext).useSortableRow('pinned', row, canMove);
    const editor = context.panel?.rowEditor?.(row, 'pinned');

    return (
        <li ref={attach} style={style} data-row-key={rowKey('pinned', row.href)}>
            {editor ?? (
                <Row
                    row={row}
                    group="pinned"
                    inset="row"
                    context={context}
                    grip={grip}
                    shortcuts={canMove ? MOVE_KEYS : undefined}
                    isDropTarget={isDropTarget}
                    isDragSource={isDragSource}
                />
            )}
        </li>
    );
}

// A category, and its feeds under it while it is unfolded.
function CategoryRow({ row, isOpen, canMove, context }: { row: ShellCategory; isOpen: boolean; canMove: boolean; context: RowContext }) {
    const listId = useId();
    const { attach, style, grip, isDropTarget, isDragSource } = use(ArrangeKitContext).useSortableRow('categories', row, canMove);
    const editor = context.panel?.rowEditor?.(row, 'categories');
    const feeds = row.feeds ?? [];
    const toggle = feeds.length > 0 && (
        <button
            type="button"
            tabIndex={-1}
            aria-expanded={isOpen}
            aria-controls={isOpen ? listId : undefined}
            onClick={() => context.panel?.onToggleExpanded?.(row.href)}
            className="grid size-full place-items-center rounded-toggle text-ink-2 hover:bg-ink/6 hover:text-ink"
        >
            <Icon name={isOpen ? 'expand' : 'next'} size="inline" />
            <span className="sr-only">
                {isOpen ? 'Hide' : 'Show'} feeds in {row.name}
            </span>
        </button>
    );

    return (
        <li ref={attach} style={style} data-row-key={rowKey('categories', row.href)}>
            {editor ?? (
                <Row
                    row={row}
                    group="categories"
                    inset="folder"
                    context={context}
                    toggle={toggle || undefined}
                    isExpanded={feeds.length > 0 ? isOpen : undefined}
                    grip={grip}
                    shortcuts={canMove ? MOVE_KEYS : undefined}
                    isDropTarget={isDropTarget}
                    isDragSource={isDragSource}
                />
            )}
            {isOpen && (
                <ul id={listId} aria-label={`Feeds in ${row.name}`} className="mt-0.5 flex flex-col gap-0.5">
                    {feeds.map((feed) => (
                        <FeedRow key={feed.href} feed={feed} context={context} />
                    ))}
                </ul>
            )}
        </li>
    );
}

function FeedRow({ feed, context }: { feed: ShellCategory; context: RowContext }) {
    const { attach, grip, isDragSource } = use(ArrangeKitContext).useFeedRow(feed, Boolean(context.panel?.arrange));
    const editor = context.panel?.rowEditor?.(feed, 'feeds');

    return (
        <li ref={attach} data-row-key={rowKey('feeds', feed.href)}>
            {editor ?? <Row row={feed} group="feeds" inset="nested" context={context} grip={grip} isDragSource={isDragSource} />}
        </li>
    );
}

type RowProps = {
    row: ShellCategory;
    group: RowGroup;
    inset: RowInset;
    context: RowContext;
    toggle?: ReactNode;
    isExpanded?: boolean;
    grip?: ReactNode;
    shortcuts?: string;
    isDropTarget?: boolean;
    isDragSource?: boolean;
};

function Row({ row, group, inset, context, toggle, isExpanded, grip, shortcuts, isDropTarget, isDragSource }: RowProps) {
    const key = rowKey(group, row.href);
    const onRowRename = context.panel?.onRowRename;

    return (
        <NavRow
            href={row.href}
            label={row.name}
            lead={rowLead(row)}
            color={row.color}
            isCurrent={row.href === context.currentHref}
            count={row.count}
            menu={context.rowMenu?.(row, group)}
            onRename={onRowRename && !row.icon ? () => onRowRename(row, group) : undefined}
            saved={row.saved}
            isTabStop={key === context.tabStopKey}
            onFocus={() => context.onRowFocus(key)}
            inset={inset}
            toggle={toggle}
            isExpanded={isExpanded}
            grip={grip ?? undefined}
            shortcuts={shortcuts}
            isDropTarget={isDropTarget}
            isDragSource={isDragSource}
        />
    );
}

// A group's quiet label (Pinned, Categories), in the meta tone so it never reads as a row; its hint or sort at the end.
const GROUP_LABEL = 'flex min-h-11 items-center justify-between gap-2 px-3 pt-3 text-meta font-semibold text-muted lg:min-h-10';

const ROW_LINK = 'a[data-row-link]';

// A built-in row's icon, a feed's letter tile, or a category's dot.
function rowLead(category: ShellCategory) {
    if (category.icon)
        return <Icon name={category.icon} className="-mx-px" />;

    if (category.tile)
        return <FeedTile initial={category.tile} color={category.color} />;

    return <FieldDot color={category.color} />;
}

// The Menu key and Shift+F10 open the row's own menu (above), so the browser's context menu stays away; a right-click
// (button 2) keeps it.
function keepMenuKeyQuiet(event: MouseEvent<HTMLElement>) {
    if (event.button === 0 && event.target instanceof HTMLElement && event.target.closest(ROW_LINK))
        event.preventDefault();
}
