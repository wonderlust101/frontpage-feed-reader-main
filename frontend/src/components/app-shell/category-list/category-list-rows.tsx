// The category list's rows: built-in rows, pins and categories (which unfold to their feeds), each kept from redrawing
// unless its own props change; the zones a drag pins or unpins over; and the line for nothing left to read.

import type { DraggableSyntheticListeners } from '@dnd-kit/core';
import { memo, use, useDeferredValue, useId, useState, type ReactNode } from 'react';
import { FeedTile } from '@/components/ui/feed-tile';
import { Icon } from '@/components/ui/icon';
import { ArrangeKitContext, rowKey, type DropZoneName, type RowGroup } from '../arrange/arrange-kit';
import type { PanelSlots, RowMenu } from './category-list';
import type { ShellCategory } from '../nav-entries';
import { DRAG_SLOT, FieldDot, NavRow, type RowInset } from '../nav-row';

// What every row needs from the list.
export interface RowContext {
    // The one row marked as the current page: the first that leads there (a pinned feed's pin, not its copy under its
    // category), so the place never shows twice.
    currentKey: string | undefined;
    tabStopKey: string;
    onRowFocus: (key: string) => void;
    rowMenu?: RowMenu;
    panel?: PanelSlots;
}

const MOVE_KEYS = 'Alt+ArrowUp Alt+ArrowDown';

// Uncategorized: no menu and no move, but a feed can be dropped on it.
export function BuiltInRow({ row, context }: { row: ShellCategory; context: RowContext }) {
    const { attach, isDropTarget } = use(ArrangeKitContext).useDropRow(row);

    return (
        <li ref={attach} data-row-key={rowKey('built-in', row.href)}>
            <Row row={row} group="built-in" inset="row" context={context} isDropTarget={isDropTarget} />
        </li>
    );
}

// Pinned, where a category or feed from below is dropped to pin it, or the area below it, where a pin is dropped to unpin
// it (a dashed edge says so while one is over it).
export function Zone({ name, children }: { name: DropZoneName; children: ReactNode }) {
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
export function EmptyPinned() {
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

interface GroupRowProps {
    group: 'pinned' | 'categories';
    row: ShellCategory;
    isOpen: boolean;
    canMove: boolean;
    isBlocked?: boolean;
    // A pinned feed's category row.
    from?: string;
    context: RowContext;
}

// A pin or a category. A category, pinned or not, takes a dropped feed on its row and unfolds to its feeds: the chevron
// turns at once, and the feeds are drawn just after, in slices the browser can breathe between, so a category of hundreds
// opens without a freeze; folding is immediate. A pinned feed is a plain row. Every row in both groups starts its lead in
// the same place, chevron or not.
export function GroupRow({ group, row, isOpen, canMove, isBlocked = false, from, context }: GroupRowProps) {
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
    const editor = rowKey(group, row.href) === context.panel?.editingKey ? context.panel.rowEditor?.(row, group) : undefined;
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
    const editor = rowKey('feeds', feed.href) === context.panel?.editingKey ? context.panel.rowEditor?.(feed, 'feeds') : undefined;

    return (
        // Out of view, a feed row skips style and layout (a category can hold hundreds), keeping the height it last had.
        <li ref={attach} data-row-key={rowKey('feeds', feed.href)} className="[contain-intrinsic-size:auto_2.75rem] [content-visibility:auto] lg:[contain-intrinsic-size:auto_2.5rem]">
            {editor ?? <Row row={feed} group="feeds" inset="nested" context={context} drag={drag} isDragSource={isDragSource} />}
        </li>
    );
}

interface RowProps {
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
}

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
export function CaughtUp() {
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
export const GROUP_LABEL = 'flex min-h-11 flex-wrap items-center justify-between gap-x-2 px-3 pt-3 text-meta font-semibold text-muted lg:min-h-10';

// A built-in row's icon, a feed's letter tile, or a category's dot.
function rowLead(category: ShellCategory) {
    if (category.icon)
        return <Icon name={category.icon} className="-mx-px" />;

    if (category.tile)
        return <FeedTile initial={category.tile} color={category.color} size="sm" />;

    return <FieldDot color={category.color} />;
}
