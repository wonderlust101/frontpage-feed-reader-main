'use client';

// The category navigation shared by the desktop panel and the phone drawer. "All items" is a permanent view, not a
// category: a neutral icon in the dot's place, marked in Lemon (Frontpage's own field) when current. Built-in entries
// (with an icon) come next; then the reader's pins, then their categories, each of which unfolds (its chevron) to its
// feeds. The whole panel is the navigation landmark, its heading, + New and inline form included, so nothing in it sits
// outside a landmark.
// The rows are one tab stop: Tab enters on the current row (or the last one focused); the arrow keys, Home and End move
// between rows; → and ← show and hide a category's feeds (← from a feed goes up to its category); Shift+F10 or the Menu
// key opens a row's "⋯" (which has no tab stop of its own); F2 renames it; Alt+↑/↓ moves a pin or a category. The same
// moves are a drag of the row itself, where the shell provides it (arrange-kit). Typing a name's first letters jumps to
// it. The keys are the list's description, for a screen reader; there is no visible hint for them yet.

import { memo, use, useDeferredValue, useId, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { VIEW_COLOR, type ShellCategory } from './nav-entries';
import { DRAG_SLOT, FeedTile, FieldDot, NavRow, type RowInset } from './nav-row';
import type { DraggableSyntheticListeners } from '@dnd-kit/core';
import { ArrangeKitContext, rowKey, type Arrange, type ArrangeGroup, type DropZoneName } from './arrange-kit';

export type RowGroup = ArrangeGroup | 'built-in';

// A row's "⋯", which may differ by where the row is (a pinned feed reorders among the pins; under its category it doesn't).
export type RowMenu = (category: ShellCategory, group: RowGroup) => ReactNode;

// `heading` names the panel ("Categories" unless given); `action` (New category) sits beside the Categories label and
// `form` under it, at the top of the categories (after the empty state while there are none); `notice` replaces
// the default empty text under the list (loading, failure, empty). `rowEditor` replaces a row while it is edited in
// place, and `onRowRename` is what F2 on a row does. `hasItems: false` holds back "All caught up" from a reader with
// nothing to read yet. `expanded` holds the categories showing their feeds; `sort` sits at the end of the Categories
// label; `arrange` makes rows movable (Alt+↑/↓ and drag). `menuRevision` changes whenever a row's menu or rename could
// (see Row); without it a row compares `rowMenu` and `onRowRename` themselves.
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
    // A note under the Categories label (the one-time touch tip on how to move a row).
    labelNote?: ReactNode;
    arrange?: Arrange;
    menuRevision?: unknown;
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
    // The one row marked as the current page: the first that leads there (a pinned feed's pin, not its copy under its
    // category), so the place never shows twice.
    currentKey: string | undefined;
    tabStopKey: string;
    onRowFocus: (key: string) => void;
    rowMenu?: RowMenu;
    panel?: PanelSlots;
};

const HOME_KEY = 'home';

const MOVE_KEYS = 'Alt+ArrowUp Alt+ArrowDown';

// How soon the next letter has to come to join the name being typed.
const TYPE_AHEAD_MS = 700;

const NAV_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'];

// `currentHref` is the current category's href, or `homeHref` on the home page.
export function CategoryList({ homeHref, categories, pinned = [], currentHref, rowMenu, panel }: CategoryListProps) {
    const labelId = useId();
    const hintId = useId();
    const pinnedId = useId();
    const ownId = useId();
    const listRef = useRef<HTMLElement>(null);
    const typed = useRef({ text: '', at: 0 });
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
    const reachable = entries.filter((entry) => !panel?.rowEditor?.(entry.row, entry.group));
    const reachableKeys = [HOME_KEY, ...reachable.map((entry) => entry.key)];
    const currentKey = currentHref === homeHref ? HOME_KEY : reachable.find((entry) => entry.row.href === currentHref)?.key;
    const tabStopKey = focusedKey && reachableKeys.includes(focusedKey) ? focusedKey : (currentKey ?? HOME_KEY);
    const context: RowContext = { currentKey, tabStopKey, onRowFocus: setFocusedKey, rowMenu, panel };
    // With New category on it, the label shows whenever the reader has categories (pinned ones included), so creating
    // one is always in the same place.
    const hasCategories = categories.some((category) => !category.icon);
    const showsCategoriesLabel = panel?.action ? hasCategories : own.length > 0 && (pinned.length > 0 || panel?.sort !== undefined);

    // After a move the row is drawn in its new place, a frame or two later (a category's feeds, a few more); focus follows
    // it there.
    function focusRow(key: string, frames = 30) {
        const link = listRef.current?.querySelector<HTMLElement>(`[data-row-key="${CSS.escape(key)}"] ${ROW_LINK}`);

        if (link) {
            link.focus();
            // Focus that was already on the row (an Alt move keeps the same link) fires no focus event to scroll it.
            keepInView(link);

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
            link.parentElement?.querySelector<HTMLButtonElement>('.row-menu-trigger')?.click();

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

        // The rest are the plain keys: with Alt, Ctrl or ⌘ they're the browser's or the system's (Alt+← is Back), and so are
        // the arrows, Home and End with Shift (selection); a capital typed with Shift still finds a row.
        if (event.altKey || event.ctrlKey || event.metaKey || (event.shiftKey && NAV_KEYS.includes(event.key)))
            return;

        if (entry && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
            event.preventDefault();
            moveInTree(entry, event.key === 'ArrowRight');

            return;
        }

        const links = Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>(ROW_LINK));
        const index = links.indexOf(link);

        if (isTypeAhead(event)) {
            typeAhead(event, links, index);

            return;
        }

        const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: links.length - 1 }[event.key];

        if (next === undefined || next < 0 || next >= links.length)
            return;

        event.preventDefault();
        links[next]?.focus();
    }

    // Letters typed within a moment of each other make one prefix, and focus goes to the next row whose name starts with
    // it; the same letter again goes on to the next such row.
    function typeAhead(event: KeyboardEvent<HTMLElement>, links: HTMLAnchorElement[], index: number) {
        const isRun = event.timeStamp - typed.current.at < TYPE_AHEAD_MS;
        const text = (isRun ? typed.current.text : '') + event.key.toLocaleLowerCase();
        const isOneLetter = [...text].every((letter) => letter === text[0]);
        const prefix = isOneLetter ? text.charAt(0) : text;
        const start = isOneLetter ? index + 1 : index;
        const match = [...links.slice(start), ...links.slice(0, start)].find((candidate) => candidate.title.toLocaleLowerCase().startsWith(prefix));

        typed.current = { text, at: event.timeStamp };

        if (!match)
            return;

        event.preventDefault();
        match.focus();
    }

    // A printable key with no modifier; a space only continues a name already being typed ("World n").
    function isTypeAhead(event: KeyboardEvent<HTMLElement>) {
        if (event.key.length !== 1 || event.altKey || event.ctrlKey || event.metaKey)
            return false;

        return event.key !== ' ' || event.timeStamp - typed.current.at < TYPE_AHEAD_MS;
    }

    // → shows a category's feeds, then goes to the first; ← hides them, or from a feed goes up to its category.
    function moveInTree(entry: Entry, isRight: boolean) {
        if (entry.group === 'feeds') {
            if (!isRight) {
                const parent = entries.findLast((candidate) => candidate.group !== 'feeds' && candidate.row.feeds?.some((feed) => feed.href === entry.row.href));

                if (parent)
                    focusRow(parent.key);
            }

            return;
        }

        if ((entry.group !== 'categories' && entry.group !== 'pinned') || !entry.row.feeds?.length)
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

// Uncategorized: no menu and no move, but a feed can be dropped on it.
function BuiltInRow({ row, context }: { row: ShellCategory; context: RowContext }) {
    const { attach, isDropTarget } = use(ArrangeKitContext).useDropRow(row);

    return (
        <li ref={attach} data-row-key={rowKey('built-in', row.href)}>
            <Row row={row} group="built-in" inset="row" context={context} isDropTarget={isDropTarget} />
        </li>
    );
}

// Pinned, where a category or feed from below is dropped to pin it, or the area below it, where a pin is dropped to unpin
// it (a dashed edge says so while one is over it).
function Zone({ name, children }: { name: DropZoneName; children: ReactNode }) {
    const { attach, isShown, isOver } = use(ArrangeKitContext).useZone(name);
    const showsUnpin = name === 'unpin' && isShown && isOver;

    return (
        <div ref={attach} className={showsUnpin ? 'rounded-control outline-dashed outline-[1.5px] outline-offset-2 outline-control-edge' : undefined}>
            {children}
        </div>
    );
}

// With nothing pinned there is no Pinned to drop on, so while a category or feed is carried a band stands in for it. It
// floats over the Categories label rather than pushing the list down, so no row moves under the pointer (and the places
// the drag measured as it began still hold).
function EmptyPinned() {
    const { attach, isShown, isOver } = use(ArrangeKitContext).useZone('pin');

    return (
        <div className="relative h-0">
            {isShown && (
                <div
                    ref={attach}
                    className={`absolute inset-x-0 top-1.5 z-10 flex h-11 items-center justify-center gap-2 rounded-toggle border-[1.5px] border-dashed bg-panel text-meta font-semibold ${isOver ? 'border-ink text-ink' : 'border-control-edge text-muted'}`}
                >
                    <Icon name="pin" size="inline" />
                    Drop here to pin
                </div>
            )}
        </div>
    );
}

// Where a row from below Pinned would be pinned: the pins make room for it, and the room is the same empty dashed slot a
// row being reordered leaves behind, so moving into Pinned looks like moving within it.
function PinPlace() {
    return <div aria-hidden="true" className={`my-0.5 ${DRAG_SLOT} h-11 lg:h-10 pointer-coarse:h-11`} />;
}

type GroupRowProps = {
    group: 'pinned' | 'categories';
    row: ShellCategory;
    isOpen: boolean;
    canMove: boolean;
    isBlocked?: boolean;
    // A pinned feed's category row.
    from?: string;
    context: RowContext;
};

// A pin or a category. A category, pinned or not, takes a dropped feed on its row and unfolds to its feeds: the chevron
// turns at once, and the feeds are drawn just after, in slices the browser can breathe between, so a category of hundreds
// opens without a freeze; folding is immediate. A pinned feed is a plain row. Every row in both groups starts its lead in
// the same place, chevron or not.
function GroupRow({ group, row, isOpen, canMove, isBlocked = false, from, context }: GroupRowProps) {
    const listId = useId();
    // Deferred from false, so a list that mounts with the category already unfolded (the drawer opening, the sidebar
    // drawn as the screen widens) draws its feeds in a pass that can be interrupted too, not in one long task.
    const showsFeeds = useDeferredValue(isOpen, false) && isOpen;
    const kit = use(ArrangeKitContext);
    // Any pin can be dragged (out of Pinned, or a feed onto a category), even the only one, which can't reorder; a category
    // can whenever it isn't held still by another sort (into Pinned, even the only one).
    const canDrag = canMove || (Boolean(context.panel?.arrange) && !isBlocked);
    const { attach, style, drag, isDragSource, pinSlot, isLeaving } = kit.useSortableRow(group, row, canDrag, isBlocked, from);
    const { attach: attachDrop, isDropTarget } = kit.useDropRow(row);
    const isCategory = !row.tile;
    const editor = context.panel?.rowEditor?.(row, group);
    const feeds = row.feeds ?? [];
    const toggle = feeds.length > 0 && (
        <button
            type="button"
            tabIndex={-1}
            aria-expanded={isOpen}
            aria-controls={isOpen ? listId : undefined}
            onClick={() => context.panel?.onToggleExpanded?.(row.href)}
            className="grid size-full place-items-center rounded-toggle text-ink-2 hover:bg-ink/6 hover:text-ink pointer-coarse:pl-2"
        >
            <Icon name={isOpen ? 'expand' : 'next'} size="inline" />
            <span className="sr-only">
                {isOpen ? 'Hide' : 'Show'} feeds in {row.name}
            </span>
        </button>
    );

    return (
        <li ref={attach} style={style} data-row-key={rowKey(group, row.href)} className={isLeaving ? 'hidden' : undefined}>
            {pinSlot === 'before' && <PinPlace />}
            {editor ?? (
                <div ref={isCategory ? attachDrop : undefined}>
                    <Row
                        row={row}
                        group={group}
                        inset="folder"
                        context={context}
                        toggle={toggle || undefined}
                        isExpanded={feeds.length > 0 ? isOpen : undefined}
                        drag={drag}
                        hasGrip={!isBlocked}
                        shortcuts={canMove ? MOVE_KEYS : undefined}
                        isDropTarget={isCategory && isDropTarget}
                        isDragSource={isDragSource}
                    />
                </div>
            )}
            {showsFeeds && (
                <ul id={listId} aria-label={`Feeds in ${row.name}`} data-feeds className="mt-0.5 flex flex-col gap-0.5">
                    {feeds.map((feed) => (
                        <FeedRow key={feed.href} feed={feed} from={row.href} context={context} />
                    ))}
                </ul>
            )}
            {pinSlot === 'after' && <PinPlace />}
        </li>
    );
}

function FeedRow({ feed, from, context }: { feed: ShellCategory; from: string; context: RowContext }) {
    const { attach, drag, isDragSource } = use(ArrangeKitContext).useFeedRow(feed, Boolean(context.panel?.arrange), from);
    const editor = context.panel?.rowEditor?.(feed, 'feeds');

    return (
        // Out of view, a feed row skips style and layout (a category can hold hundreds), keeping the height it last had.
        <li ref={attach} data-row-key={rowKey('feeds', feed.href)} className="[contain-intrinsic-size:auto_2.75rem] [content-visibility:auto] lg:[contain-intrinsic-size:auto_2.5rem]">
            {editor ?? <Row row={feed} group="feeds" inset="nested" context={context} drag={drag} isDragSource={isDragSource} />}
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
    drag?: DraggableSyntheticListeners;
    hasGrip?: boolean;
    shortcuts?: string;
    isDropTarget?: boolean;
    isDragSource?: boolean;
};

// Every row redraws with the list: when a drag starts or moves, focus moves, or the shell's state changes (a toast, an
// announcement, "Saved" on one row). What a row shows only changes with its own props, so it is kept unless they do. The
// drag and chevron are made afresh each time, so only whether there is one counts: the chevron's state comes as
// `isExpanded`, and a kept one's handler is an earlier render's, so `panel.onToggleExpanded` must work from any copy (a
// functional state update), as dnd-kit's listeners do. Of the list's context: whether this row is the current one or the tab stop, and its menu
// and rename, which the shell makes afresh each render; with `panel.menuRevision` the row compares that instead, so a
// shell whose menus change only with its data (the reader's library and sort) keeps its rows between other renders.
const Row = memo(RowContent, (before, after) =>
    (Object.keys(after) as (keyof RowProps)[]).every((key) => {
        if (key === 'drag' || key === 'toggle')
            return Boolean(before[key]) === Boolean(after[key]);

        return key === 'context' ? isSameContext(before, after) : before[key] === after[key];
    }));

function isSameContext(before: RowProps, after: RowProps): boolean {
    const key = rowKey(after.group, after.row.href);
    const was = before.context;
    const is = after.context;
    const isSameMenu = is.panel?.menuRevision === undefined
        ? was.rowMenu === is.rowMenu && was.panel?.onRowRename === is.panel?.onRowRename
        : was.panel?.menuRevision === is.panel.menuRevision;

    return (key === was.currentKey) === (key === is.currentKey) && (key === was.tabStopKey) === (key === is.tabStopKey) && isSameMenu;
}

function RowContent({ row, group, inset, context, toggle, isExpanded, drag, hasGrip, shortcuts, isDropTarget, isDragSource }: RowProps) {
    const key = rowKey(group, row.href);
    const onRowRename = context.panel?.onRowRename;

    return (
        <NavRow
            href={row.href}
            label={row.name}
            lead={rowLead(row)}
            color={row.color}
            isCurrent={key === context.currentKey}
            count={row.count}
            menu={context.rowMenu?.(row, group)}
            onRename={onRowRename && !row.icon ? () => onRowRename(row, group) : undefined}
            saved={row.saved}
            isTabStop={key === context.tabStopKey}
            onFocus={() => context.onRowFocus(key)}
            inset={inset}
            toggle={toggle}
            isExpanded={isExpanded}
            drag={drag}
            hasGrip={hasGrip}
            shortcuts={shortcuts}
            isDropTarget={isDropTarget}
            isDragSource={isDragSource}
        />
    );
}

// Nothing left to read: one of a few lines in Frontpage's desk voice, a new one each day (UTC, so the server and the
// browser agree but for a request that crosses midnight).
function CaughtUp() {
    const [line] = useState(() => CAUGHT_UP_LINES[Math.floor(Date.now() / DAY_MS) % CAUGHT_UP_LINES.length]);

    return (
        <p suppressHydrationWarning className="mt-3 px-3 text-meta text-muted">
            {line}
        </p>
    );
}

const CAUGHT_UP_LINES = ['All caught up. Go stretch your legs.', 'Desk’s clear. Top up your coffee.', 'Nothing new. The world can wait.'];

const DAY_MS = 86_400_000;

// A group's quiet label (Pinned, Categories), in the meta tone so it never reads as a row; the sort at its end.
const GROUP_LABEL = 'flex min-h-11 flex-wrap items-center justify-between gap-x-2 px-3 pt-3 text-meta font-semibold text-muted lg:min-h-10';

const ROW_LINK = 'a[data-row-link]';

// A built-in row's icon, a feed's letter tile, or a category's dot.
function rowLead(category: ShellCategory) {
    if (category.icon)
        return <Icon name={category.icon} className="-mx-px" />;

    if (category.tile)
        return <FeedTile initial={category.tile} color={category.color} />;

    return <FieldDot color={category.color} />;
}

// A row focused past a long unfolded category lands among feed rows not drawn yet (content-visibility), which draw as
// the list scrolls to it and push it out of view; for a few frames it is brought back into view (`nearest` leaves a row
// already showing, in the sidebar or the drawer, where it is).
function keepFocusInView(event: FocusEvent<HTMLElement>) {
    if (event.target.matches(ROW_LINK))
        keepInView(event.target);
}

// A row taller than the space left between the list's sticky strips and a toast (a long name at large text) is lined
// up by its top, just under the strip, rather than by whichever edge is nearer.
export function keepInView(link: HTMLElement) {
    let frames = 0;

    function check() {
        frames += 1;

        if (document.activeElement !== link)
            return;

        const scroller = scrollerOf(link);
        const style = scroller && getComputedStyle(scroller);
        const space = scroller && style ? scroller.clientHeight - parseFloat(style.scrollPaddingTop || '0') - parseFloat(style.scrollPaddingBottom || '0') : Infinity;

        link.scrollIntoView({ block: link.offsetHeight > space ? 'start' : 'nearest' });

        if (frames < KEEP_IN_VIEW_FRAMES)
            requestAnimationFrame(check);
    }

    requestAnimationFrame(check);
}

function scrollerOf(element: HTMLElement): HTMLElement | null {
    for (let node = element.parentElement; node; node = node.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(node).overflowY))
            return node;
    }

    return null;
}

const KEEP_IN_VIEW_FRAMES = 4;

// The Menu key and Shift+F10 open the row's own menu (above), so the browser's context menu stays away; a right-click
// (button 2) keeps it.
function keepMenuKeyQuiet(event: MouseEvent<HTMLElement>) {
    if (event.button === 0 && event.target instanceof HTMLElement && event.target.closest(ROW_LINK))
        event.preventDefault();
}
