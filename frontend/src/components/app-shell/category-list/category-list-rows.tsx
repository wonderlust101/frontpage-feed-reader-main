// The category list's rows: pins, Uncategorized and categories (which unfold to their feeds); the zones a drag pins or
// unpins over; and the line for nothing left to read.

import { useDeferredValue, useId, useState, type ReactNode } from 'react';
import { FeedTile } from '@/components/ui/feed-tile';
import { Icon } from '@/components/ui/icon';
import { StatusPill } from '@/components/ui/status-pill';
import { rowKey, type Arrange, type DropZoneName, type RowGroup } from '../arrange/arrange-kit';
import { useDropRow, useFeedRow, useSortableRow, useZone } from '../arrange/hooks/use-arrange-kit';
import type { RowMenu, RowRename } from './category-list';
import type { ShellCategory } from '../nav-entries';
import { DRAG_SLOT, FieldDot, NavRow, type RowDrag, type RowInset } from '../nav-row';
import { RowUndo } from '../row-undo';

// What every row needs from the list.
export interface RowContext {
    // The one row marked as the current page: the first that leads there (a pinned feed's pin, not its copy under its
    // category), so the place never shows twice.
    currentKey: string | undefined;
    tabStopKey: string;
    onRowFocus: (key: string) => void;
    rowMenu?: RowMenu;
    rename?: RowRename;
    onToggle?: (href: string) => void;
    arrange?: Arrange;
}

const MOVE_KEYS = 'Alt+ArrowUp Alt+ArrowDown';

// Uncategorized: a folder that unfolds to its feeds and takes a dropped feed, but has no menu and never moves.
export function BuiltInRow({ row, isOpen, context }: { row: ShellCategory; isOpen: boolean; context: RowContext }) {
    const { attach, isDropTarget } = useDropRow(row);

    return (
        <li data-row-key={rowKey('built-in', row.href)}>
            <Folder group="built-in" row={row} isOpen={isOpen} context={context} drag={isDropTarget ? { state: 'target' } : undefined} attachDrop={attach} />
        </li>
    );
}

// Pinned, where a category or feed from below is dropped to pin it (its slot opens after the last pin as the drag
// starts, and moves among the pins while one is aimed at), or the area below it, where a pin is dropped to unpin it (a
// dashed edge says so while one is over it).
export function Zone({ name, children }: { name: DropZoneName; children: ReactNode }) {
    const { attach, isShown, isOver, isAimingAmongPins } = useZone(name);
    const showsUnpin = name === 'unpin' && isShown && isOver;

    return (
        <div ref={attach} className={showsUnpin ? 'rounded-control outline-dashed outline-[1.5px] outline-offset-2 outline-control-edge' : undefined}>
            {children}
            {name === 'pin' && isShown && !isAimingAmongPins && <PinSlot />}
        </div>
    );
}

// With nothing pinned there is no Pinned to drop on, so while a category or feed is carried its heading and slot open
// above Categories. They open once, as the drag starts, and the drag measures its places again after that one shift.
export function EmptyPinned() {
    const { attach, isShown } = useZone('pin');

    return (
        isShown && (
            <div ref={attach}>
                <div className={GROUP_LABEL}>
                    <h3>Pinned</h3>
                </div>
                <PinSlot />
            </div>
        )
    );
}

// The pin drop place: the reorder slot's look, saying what it is for.
function PinSlot() {
    return (
        <div aria-hidden="true" className={`my-0.5 flex h-11 items-center justify-center gap-2 text-meta font-semibold text-ink lg:h-10 pointer-coarse:h-11 ${DRAG_SLOT}`}>
            <Icon name="pin" size="inline" />
            Drop to pin it here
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

// A pin or a category. A category, pinned or not, takes a dropped feed on its row and unfolds to its feeds (Folder). A
// pinned feed is a plain row.
export function GroupRow({ group, row, isOpen, canMove, isBlocked = false, from, context }: GroupRowProps) {
    // Any pin can be dragged (out of Pinned, or a feed onto a category), even the only one, which can't reorder; a category
    // can whenever it isn't held still by another sort (into Pinned, even the only one).
    const canDrag = canMove || (Boolean(context.arrange) && !isBlocked);
    const { attach, style, drag, isDragSource, pinSlot, isLeaving } = useSortableRow(group, row, canDrag, isBlocked, from);
    const { attach: attachDrop, isDropTarget } = useDropRow(row);
    const isCategory = !row.tile;
    // Its own value, not written inside the row's JSX, so it is kept while these stay the same.
    const rowDrag: RowDrag = { listeners: drag, hasGrip: !isBlocked, state: isDragSource ? 'source' : isCategory && isDropTarget ? 'target' : undefined };

    return (
        <li ref={attach} style={style} data-row-key={rowKey(group, row.href)} className={isLeaving ? 'hidden' : undefined}>
            {pinSlot === 'before' && <PinPlace />}
            <Folder
                group={group}
                row={row}
                isOpen={isOpen}
                context={context}
                drag={rowDrag}
                shortcuts={canMove ? MOVE_KEYS : undefined}
                attachDrop={isCategory ? attachDrop : undefined}
            />
            {pinSlot === 'after' && <PinPlace />}
        </li>
    );
}

interface FolderProps {
    group: 'pinned' | 'built-in' | 'categories';
    row: ShellCategory;
    isOpen: boolean;
    context: RowContext;
    drag?: RowDrag;
    shortcuts?: string;
    // Where a dragged feed lands: the row alone, not its feeds.
    attachDrop?: (node: HTMLElement | null) => void;
}

// A row and, while it is unfolded, its feeds: the chevron turns at once, and the feeds are drawn just after, in slices the
// browser can breathe between, so a category of hundreds opens without a freeze; folding is immediate. Every folder starts
// its lead in the same place, chevron or not.
function Folder({ group, row, isOpen, context, drag, shortcuts, attachDrop }: FolderProps) {
    const listId = useId();
    // Deferred from false, so a list that mounts with the category already unfolded (the drawer opening, the sidebar
    // drawn as the screen widens) draws its feeds in a pass that can be interrupted too, not in one long task.
    const showsFeeds = useDeferredValue(isOpen, false) && isOpen;
    const { onToggle } = context;
    const editor = context.rename && rowKey(group, row.href) === context.rename.editingKey ? context.rename.editor(row, group) : undefined;
    const feeds = row.feeds ?? [];
    const toggle = feeds.length > 0 && (
        <button
            type="button"
            tabIndex={-1}
            aria-expanded={isOpen}
            aria-controls={isOpen ? listId : undefined}
            onClick={() => onToggle?.(row.href)}
            className="grid size-full place-items-center rounded-toggle text-ink-2 hover:bg-ink/6 hover:text-ink pointer-coarse:pl-2"
        >
            <Icon name={isOpen ? 'expand' : 'next'} size="inline" />
            <span className="sr-only">
                {isOpen ? 'Hide' : 'Show'} feeds in {row.name}
            </span>
        </button>
    );

    return (
        <>
            {editor ?? (
                <div ref={attachDrop}>
                    <Row
                        row={row}
                        group={group}
                        inset="folder"
                        context={context}
                        health={isOpen ? undefined : row.health}
                        toggle={toggle || undefined}
                        isExpanded={feeds.length > 0 ? isOpen : undefined}
                        drag={drag}
                        shortcuts={shortcuts}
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
        </>
    );
}

function FeedRow({ feed, from, context }: { feed: ShellCategory; from: string; context: RowContext }) {
    const { attach, drag, isDragSource } = useFeedRow(feed, Boolean(context.arrange), from);
    const rowDrag: RowDrag = { listeners: drag, state: isDragSource ? 'source' : undefined };
    const editor = context.rename && rowKey('feeds', feed.href) === context.rename.editingKey ? context.rename.editor(feed, 'feeds') : undefined;

    return (
        // Out of view, a feed row skips style and layout (a category can hold hundreds), keeping the height it last had.
        <li ref={attach} data-row-key={rowKey('feeds', feed.href)} className="[contain-intrinsic-size:auto_2.75rem] [content-visibility:auto] lg:[contain-intrinsic-size:auto_2.5rem]">
            {editor ?? <Row row={feed} group="feeds" inset="nested" context={context} health={feed.health} drag={rowDrag} />}
        </li>
    );
}

interface RowProps {
    row: ShellCategory;
    group: RowGroup;
    inset: RowInset;
    context: RowContext;
    // Apart from `row`: a category's shows only while folded, since unfolded its feeds show their own.
    health: ShellCategory['health'];
    toggle?: ReactNode;
    isExpanded?: boolean;
    drag?: RowDrag;
    shortcuts?: string;
}

// A row of the list: its place, menu and rename are read from the list's context.
function Row({ row, group, inset, context, health, toggle, isExpanded, drag, shortcuts }: RowProps) {
    const key = rowKey(group, row.href);
    // Read out of the context first: a closure over `context` itself would change with every list render.
    const { currentKey, tabStopKey, onRowFocus, rowMenu } = context;
    const onRowRename = context.rename?.onStart;
    // A built-in row (Uncategorized) isn't one the reader made: nothing to change in a menu, no name to change.
    const isBuiltIn = Boolean(row.icon);

    return (
        <NavRow
            href={row.href}
            label={row.name}
            lead={rowLead(row)}
            color={row.color}
            isCurrent={key === currentKey}
            count={row.count}
            menu={isBuiltIn ? undefined : rowMenu?.(row, group)}
            onRename={onRowRename && !isBuiltIn ? () => onRowRename(row, group) : undefined}
            saved={row.saved}
            undo={row.undo && <RowUndo label={`filing under ${row.name}`} onUndo={row.undo.onUndo} onEnd={row.undo.onEnd} />}
            health={health}
            isTabStop={key === tabStopKey}
            onFocus={() => onRowFocus(key)}
            inset={inset}
            toggle={toggle}
            isExpanded={isExpanded}
            drag={drag}
            shortcuts={shortcuts}
        />
    );
}

// Nothing left to read: the All caught up pill over one of a few lines in Frontpage's desk voice, a new one each day (UTC, so the server and the
// browser agree but for a request that crosses midnight).
export function CaughtUp() {
    const [line] = useState(() => CAUGHT_UP_LINES[Math.floor(Date.now() / DAY_MS) % CAUGHT_UP_LINES.length]);

    // The pill is decoration (aria-hidden); the line says it in words.
    return (
        <div className="mt-3 flex flex-col items-start gap-2 px-3">
            <StatusPill icon="caught-up" disc="var(--color-field-tangerine)">
                All caught up
            </StatusPill>
            <p suppressHydrationWarning className="text-meta text-muted">
                {line}
            </p>
        </div>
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
        return <FeedTile initial={category.tile} color={category.color} size="sm" iconUrl={category.iconUrl} />;

    return <FieldDot color={category.color} />;
}
