'use client';

// Drag to arrange the sidebar: pins among pins, categories among categories (only in Your order), a feed onto a
// category row to move it there, and a category or feed into Pinned to pin it where it lands (the pins make room around a
// dashed slot, as in a reorder; an empty Pinned shows a band to drop on while something is carried), or a pin out below Pinned to unpin it (a
// pinned feed dropped on a category row is filed there instead, still pinned). The whole row picks it up: with a mouse
// once it moves a few pixels (a click still opens the row), on a touch screen once it is pressed and held (a swipe still
// scrolls the list). The chip names the move ("Sidebar.io › Film and television", "› Pinned", "› Unpin"); a category a
// feed would land on lights in its field with an ink ring. Nothing opens or folds, and feed rows never take a drop. Each
// step is announced. With a keyboard the same moves are Alt+↑/↓ and the rows' Reorder ›, Pin and Move to category ›.

import {
    DndContext,
    DragOverlay,
    MouseSensor,
    pointerWithin,
    TouchSensor,
    useDndContext,
    useDraggable,
    useDroppable,
    useSensor,
    useSensors,
    type Announcements,
    type CollisionDetection,
    type DragEndEvent,
    type DragMoveEvent,
    type Modifier,
    type DragStartEvent,
    type UniqueIdentifier,
} from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS, getEventCoordinates } from '@dnd-kit/utilities';
import { createContext, use, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { rowKey, type Arrange, type ArrangeGroup, type ArrangeKit, type ArrangeRow, type DropZone, type DropZoneName } from './arrange-kit';
import type { ShellCategory } from './nav-entries';
import { FeedTile } from './nav-row';

// `accepts`: a category's own row, which a feed can be dropped on; `from`, a dragged feed's category row; `blocked`, a
// category under another sort, whose drag holds still.
interface RowData { group: ArrangeGroup; row: ShellCategory; accepts: boolean; from?: string; blocked?: boolean }

// What a dragged or hovered row carries (dnd-kit types it as unknown).
function dataOf(source: { data: { current?: unknown } } | null | undefined): RowData | undefined {
    return source?.data.current as RowData | undefined;
}

// Pinned or the area below it, as a drop target (a droppable's data carries the zone).
function zoneOf(source: { data: { current?: unknown } } | null | undefined): DropZoneName | undefined {
    return (source?.data.current as { zone?: DropZoneName } | undefined)?.zone;
}

// Where a row from below Pinned would land: just before or after this pin (its row key).
interface PinSlot { key: string; after: boolean }

// `isPinning`: a row from below is over Pinned, so the one dashed slot is the place among the pins: a category's own row
// closes up (it leaves the list once pinned) and a feed's looks as it is (it stays under its category).
const PinContext = createContext<{ slot: PinSlot | null; isPinning: boolean }>({ slot: null, isPinning: false });

// A feed, under its category or pinned (a pin with a letter tile): either can be filed under another category.
function isFeed(data: RowData | undefined): boolean {
    return data?.group === 'feeds' || (data?.group === 'pinned' && Boolean(data.row.tile));
}

// Inside Pinned, a pin takes the place nearest it among the pins, and a category or feed from below is pinned beside the
// nearest pin (or onto an empty Pinned's band). Below Pinned, a feed (pinned or not) lands on the category row under the
// pointer (never the one it is in), a pinned row otherwise unpins, and a category takes the place nearest it among the
// categories.
const detect: CollisionDetection = (args) => {
    const active = dataOf(args.active);

    if (!active || active.blocked)
        return [];

    const among = (keep: (data: RowData | undefined, zone: DropZoneName | undefined) => boolean) => ({
        ...args,
        droppableContainers: args.droppableContainers.filter((entry) => keep(dataOf(entry), zoneOf(entry))),
    });
    const isInPinned = pointerWithin(among((_, zone) => zone === 'pin')).length > 0;

    if (isInPinned) {
        // From below, the pin under the pointer (where the slot opens); otherwise, or in the label, the nearest.
        const under = active.group === 'pinned' ? [] : pointerWithin(among((data) => data?.group === 'pinned'));
        const pins = under.length > 0 ? under : closestTop(among((data) => data?.group === 'pinned'));

        return pins.length > 0 || active.group === 'pinned' ? pins : pointerWithin(among((_, zone) => zone === 'pin'));
    }

    if (isFeed(active)) {
        const rows = pointerWithin(among((data) => Boolean(data?.accepts) && data?.row.href !== active.from));

        if (rows.length > 0 || active.group === 'feeds')
            return rows;
    }

    if (active.group === 'pinned')
        return belowPinned(args);

    // Let go beside the list (over the page), a category stays where it was, as a pin or a feed does.
    return isInColumn(args) ? closestTop(among((data) => data?.group === active.group)) : [];
};

// The pointer is within the list's column: across the width of the rows below Pinned (the unpin zone spans it).
function isInColumn({ droppableContainers, droppableRects, pointerCoordinates }: Parameters<CollisionDetection>[0]): boolean {
    const zone = droppableContainers.find((entry) => zoneOf(entry) === 'unpin');
    const rows = zone && droppableRects.get(zone.id);

    return Boolean(rows && pointerCoordinates && pointerCoordinates.x >= rows.left && pointerCoordinates.x <= rows.right);
}

// A pin anywhere below Pinned, in the list's column, unpins: over the rows, or the empty space under them (the unpin zone
// is drawn only around the rows, so it is measured from Pinned's foot down).
const belowPinned: CollisionDetection = (args) => {
    const { droppableContainers, droppableRects, pointerCoordinates } = args;
    const pinZone = droppableContainers.find((entry) => zoneOf(entry) === 'pin');
    const unpinZone = droppableContainers.find((entry) => zoneOf(entry) === 'unpin');
    const pins = pinZone && droppableRects.get(pinZone.id);
    const isBelow = pins && pointerCoordinates && pointerCoordinates.y > pins.bottom && isInColumn(args);

    return unpinZone && isBelow ? [{ id: unpinZone.id, data: { droppableContainer: unpinZone, value: 0 } }] : [];
};

// The place whose top is nearest the chip's. A category's block holds its feeds while it is unfolded, so its middle can
// be far below its row; the chip is a row's height, so tops compare like with like, and a row picked up is over its own
// place until it moves.
const closestTop: CollisionDetection = ({ collisionRect, droppableRects, droppableContainers }) =>
    droppableContainers
        .flatMap((container) => {
            const rect = droppableRects.get(container.id);

            return rect ? [{ id: container.id, data: { droppableContainer: container, value: Math.abs(rect.top - collisionRect.top) } }] : [];
        })
        .sort((a, b) => a.data.value - b.data.value);

export function ArrangeArea({ arrange, children }: { arrange: Arrange | undefined; children: ReactNode }) {
    // dnd-kit numbers its ids with a counter, which differs between the server and the browser; a React id doesn't.
    const id = useId();
    const sensors = useSensors(
        useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    );
    const [dragged, setDragged] = useState<RowData | null>(null);
    const [pinSlot, setPinSlot] = useState<PinSlot | null>(null);
    const [isPinning, setIsPinning] = useState(false);
    // One value while neither changes: every row reads it, and a new object would redraw them all on each render here.
    const pinContext = useMemo(() => ({ slot: pinSlot, isPinning }), [pinSlot, isPinning]);
    // The drop reads the slot as it was last drawn, not a render behind.
    const pinSlotRef = useRef<PinSlot | null>(null);
    // The announcements' live region sits in the list, not at the end of <body>: in the phone drawer (a modal dialog)
    // the rest of the page is inert, and a region there would never be read.
    const [regionHost, setRegionHost] = useState<HTMLElement | null>(null);
    // Measures the drop places again (given by MeasureAgain, inside the drag context).
    const measureAgain = useRef<() => void>(() => {});
    // Lets the click through again once the button that picked the row up is let go (see blockReleaseClick).
    const unblockClick = useRef<() => void>(() => {});

    function onDragStart({ active, activatorEvent }: DragStartEvent) {
        const data = dataOf(active);

        // Under another sort a category can't move: its drag carries nothing.
        setDragged(data && !data.blocked ? data : null);

        // Drawn away with the pickup rather than at the drop, where nothing could make up for the rows it moves: the chip's
        // hold takes in the shift (as with the folding feed lists), and the drop places are measured again once it's drawn.
        const isChanged = Boolean(data && !data.blocked && arrange?.onPickUp?.());

        requestAnimationFrame(() => settleAfterPickUp(isChanged));

        unblockClick.current = blockReleaseClick();
        window.addEventListener('keydown', keepEscapeForDrag, { capture: true });
        notePickUp(String(active.id), getEventCoordinates(activatorEvent) ?? { x: 0, y: 0 });
        window.addEventListener('mousemove', trackPointer, { capture: true, passive: true });
        window.addEventListener('touchmove', trackPointer, { capture: true, passive: true });
    }

    // Over a pin with a row from below Pinned: before or after it, by which half of it the pointer is in, both read as they
    // are on screen now (the list may have scrolled since the pickup). Run on every move and on every change of target,
    // since a move reports the target the pointer had before it.
    function onDragMove({ active, over }: DragMoveEvent) {
        const isOverPin = over && dataOf(over)?.group === 'pinned' && dataOf(active)?.group !== 'pinned';
        const pin = isOverPin ? (shownRow(String(over.id))?.getBoundingClientRect() ?? over.rect) : null;
        const slot = over && pin ? { key: String(over.id), after: pointer.y > pin.top + pin.height / 2 } : null;

        if (slot?.key !== pinSlotRef.current?.key || slot?.after !== pinSlotRef.current?.after) {
            pinSlotRef.current = slot;
            setPinSlot(slot);
        }

        setIsPinning(dataOf(active)?.group !== 'pinned' && (zoneOf(over) === 'pin' || dataOf(over)?.group === 'pinned'));
    }

    // However a drag ends (a drop, a release in place, Escape), the row it picked up had focus and was hidden while
    // carried, which took the focus away: it goes back to the row, unless a move puts it somewhere else.
    // Once the pickup is drawn: how far it moved the row (the folding feed lists, the touch tip going), and, where the
    // pickup changed the layout, the drop places where they now are.
    // The chip may take a frame or two to be set down; until then there is nothing to measure it by.
    function settleAfterPickUp(isChanged: boolean, frames = SETTLE_FRAMES) {
        if (!noteShift() && frames > 0) {
            requestAnimationFrame(() => settleAfterPickUp(isChanged, frames - 1));

            return;
        }

        if (isChanged)
            measureAgain.current();
    }

    function onDragDone({ active }: { active: { id: UniqueIdentifier; data: { current?: unknown } } }) {
        const data = dataOf(active);

        // Where the row (its dashed place) is as it's let go, to hold it there once the feed lists come back.
        if (data && !data.blocked && data.group !== 'feeds')
            Object.assign(picked, { href: data.row.href, released: shownRow(picked.key)?.querySelector(ROW_LINK)?.getBoundingClientRect().top ?? null });

        setDragged(null);
        pinSlotRef.current = null;
        setPinSlot(null);
        setIsPinning(false);
        unblockClick.current();
        window.removeEventListener('keydown', keepEscapeForDrag, { capture: true });
        window.removeEventListener('mousemove', trackPointer, { capture: true });
        window.removeEventListener('touchmove', trackPointer, { capture: true });
        refocusIfLost(String(active.id));
    }

    function onDragEnd({ active, over, delta }: DragEndEvent) {
        const slot = pinSlotRef.current;
        // Let go within a few px of where it was picked up: no move, even if the rows have shifted under the pointer
        // since (the touch tip going, the feed lists folding).
        const isInPlace = noteEnd(Math.hypot(delta.x, delta.y - picked.onDrag) < IN_PLACE_PX);

        onDragDone({ active });

        const from = dataOf(active);
        const to = over?.data.current as (RowData & { sortable?: { index: number } }) | undefined;
        const zone = zoneOf(over);

        if (!arrange || !from || !over || active.id === over.id || isInPlace)
            return;

        if (from.group !== 'pinned' && (zone === 'pin' || to?.group === 'pinned'))
            arrange.onPin(from.row, to?.sortable ? to.sortable.index + (slot?.after ? 1 : 0) : 0);
        else if (from.group === 'pinned' && zone === 'unpin')
            arrange.onUnpin(from.row);
        else if (!to)
            return;
        else if (isFeed(from) && to.accepts)
            arrange.onDropFeed(from.row, to.row);
        else if (from.group !== 'feeds' && to.group === from.group && to.sortable)
            arrange.onMove(from.row, from.group, to.sortable.index);
    }

    // Letting go of a category or pin brings the feed lists back (components.css), above the row too, which would push it
    // down (on a phone, by every feed of a long open category): the list scrolls so the row, in its new place, is where it
    // was let go. (What picking up moves is held in noteShift.)
    useLayoutEffect(() => {
        if (dragged || picked.released === null)
            return;

        const link = Array.from(document.querySelectorAll<HTMLElement>(`${ROW_LINK}[href="${window.CSS.escape(picked.href)}"]`)).find((entry) => entry.checkVisibility());
        const scroller = link && scrollerOf(link);

        if (link && scroller)
            scroller.scrollTop += link.getBoundingClientRect().top - picked.released;

        picked.released = null;
    }, [dragged]);

    // What is carried, for components.css: a category or pin folds the feed lists away, so each place is one row; a feed
    // has feed rows out of view drawn in full, as the drop places are measured once, at the pickup.
    return (
        <div ref={setRegionHost} data-dragging={dragged ? (dragged.group === 'feeds' ? 'feed' : 'row') : undefined}>
            <DndContext
                id={id}
                sensors={sensors}
                autoScroll={AUTO_SCROLL}
                modifiers={HELD_AT_PICKUP}
                collisionDetection={detect}
                onDragStart={onDragStart}
                onDragMove={onDragMove}
                onDragOver={onDragMove}
                onDragEnd={onDragEnd}
                onDragCancel={onDragDone}
                accessibility={{ announcements: ANNOUNCEMENTS, container: regionHost ?? undefined, screenReaderInstructions: NO_INSTRUCTIONS }}
            >
                <PinContext value={pinContext}>{children}</PinContext>
                <MeasureAgain
                    onReady={(measure) => {
                        measureAgain.current = measure;
                    }}
                />
                {/* No drop animation: the row is already in its new place, and a glide back would read as a refusal. */}
                {/* The chip lets the wheel through to the list under it (the drag follows the pointer on the page). */}
                <DragOverlay dropAnimation={null} modifiers={dragged?.group === 'feeds' ? FEED_CHIP : ROW_CHIP} className="pointer-events-none">
                    {dragged && <DragChip dragged={dragged} />}
                </DragOverlay>
            </DndContext>
        </div>
    );
}

// One group's rows, in their order (row keys): the pins, or the categories.
export function SortableGroup({ group, keys, children }: { group: 'pinned' | 'categories'; keys: string[]; children: ReactNode }) {
    return (
        <SortableContext id={group} items={keys} strategy={verticalListSortingStrategy}>
            {children}
        </SortableContext>
    );
}

// A pin or a category, sortable within its group when `canDrag`. It moves with what it holds (a category's feeds), so
// its element is the whole block; a feed lands on its row alone (useDropRow).
export function useSortableRow(group: 'pinned' | 'categories', row: ShellCategory, canDrag: boolean, blocked = false, from?: string): ArrangeRow {
    const data: RowData = { group, row, accepts: false, blocked, from };
    const sortable = useSortable({ id: rowKey(group, row.href), data, disabled: { draggable: !canDrag && !blocked, droppable: false } });
    const { slot, isPinning } = use(PinContext);
    const pinSlot = slot?.key === rowKey(group, row.href) ? (slot.after ? 'after' : 'before') : undefined;

    return {
        attach: sortable.setNodeRef,
        style: { transform: CSS.Translate.toString(sortable.transform), transition: sortable.transition },
        drag: canDrag || blocked ? sortable.listeners : undefined,
        isBlocked: blocked,
        pinSlot,
        isDragSource: sortable.isDragging && !blocked && !isPinning,
        isLeaving: sortable.isDragging && isPinning,
        isDropTarget: false,
    };
}

// A feed under its category: dragged onto another category row to move it there.
export function useFeedRow(feed: ShellCategory, canDrag: boolean, from: string): ArrangeRow {
    const data: RowData = { group: 'feeds', row: feed, accepts: false, from };
    const draggable = useDraggable({ id: rowKey('feeds', feed.href), data, disabled: !canDrag });
    const drag = canDrag ? draggable.listeners : undefined;
    const { isPinning } = use(PinContext);

    return { attach: draggable.setNodeRef, style: undefined, drag, isDragSource: draggable.isDragging && !isPinning, isDropTarget: false };
}

// A category's own row (or Uncategorized's): where a dragged feed lands.
export function useDropRow(row: ShellCategory): Pick<ArrangeRow, 'attach' | 'isDropTarget'> {
    const droppable = useDroppable({ id: rowKey('feeds', `into:${row.href}`), data: { group: 'feeds', row, accepts: true } satisfies RowData });
    const isFeedOver = droppable.isOver && isFeed(dataOf(droppable.active));

    return { attach: droppable.setNodeRef, isDropTarget: isFeedOver };
}

// Pinned, to pin a row from below it, or the area below it, to unpin a pin.
export function useZone(zone: DropZoneName): DropZone {
    const droppable = useDroppable({ id: `zone:${zone}`, data: { zone } });
    const active = dataOf(droppable.active);
    const isShown = zone === 'pin' ? Boolean(active && !active.blocked && active.group !== 'pinned') : active?.group === 'pinned';

    return { attach: droppable.setNodeRef, isShown, isOver: droppable.isOver };
}

// What follows the pointer: the row's name, and for a feed, where it would go.
function DragChip({ dragged }: { dragged: RowData }) {
    const { over } = useDndContext();
    const { row } = dragged;
    const zone = zoneOf(over);
    const isPinning = dragged.group !== 'pinned' && (zone === 'pin' || dataOf(over)?.group === 'pinned');
    const isUnpinning = dragged.group === 'pinned' && zone === 'unpin';
    const filedUnder = isFeed(dragged) && dataOf(over)?.accepts ? dataOf(over)!.row.name : null;
    const target = isPinning ? 'Pinned' : isUnpinning ? 'Unpin' : filedUnder;

    return (
        <div className="drag-chip flex w-max max-w-[min(20rem,calc(100vw-1.5rem))] items-start gap-2.5 rounded-control border-[1.5px] border-control-edge bg-workspace px-3 py-2 text-ui leading-6 font-semibold text-ink">
            <span className="flex h-6 flex-none items-center">
                {row.tile ? <FeedTile initial={row.tile} color={row.color} /> : <span aria-hidden="true" className="field-dot fill-edge size-3 flex-none rounded-full" style={{ background: row.color }} />}
            </span>
            {/* What's carried, then where it would go under it, each with the chip's width: names wrap as in the rows, so
                two that start alike stay apart (two lines hold a category's longest, 50 characters; a feed's long title is
                cut at three). */}
            <span className="flex min-w-0 flex-col">
                <span className="line-clamp-3 [overflow-wrap:break-word]">{row.name}</span>
                {target && (
                    <span className="flex items-start gap-1.5 font-medium text-ink-2">
                        <Icon name={isPinning ? 'pin' : isUnpinning ? 'unpin' : 'next'} size="inline" className="mt-1 flex-none" />
                        <span className="line-clamp-3 [overflow-wrap:break-word]">{target}</span>
                    </span>
                )}
            </span>
        </div>
    );
}

// Escape during a drag cancels only the drag (dnd-kit still hears it): the drawer, a modal dialog, would otherwise close
// as well.
function keepEscapeForDrag(event: KeyboardEvent) {
    if (event.key === 'Escape')
        event.preventDefault();
}

// The release's click is the drag's: it neither opens the row nor reaches anything around it (the drawer closes on a
// link's click).
function preventClick(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
}

// Where the pointer or finger is on screen during a drag (one drag at a time), and the row picked up: where it was then,
// and how far folding the feed lists moved it.
const pointer = { y: 0 };
const picked: { key: string; x: number; top: number; onDrag: number; reach: number; href: string; released: number | null } = {
    key: '',
    x: 0,
    top: 0,
    onDrag: 0,
    reach: 0,
    href: '',
    released: null,
};

const ROW_LINK = 'a[data-row-link]';

function scrollerOf(element: HTMLElement): HTMLElement | null {
    for (let node = element.parentElement; node; node = node.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(node).overflowY))
            return node;
    }

    return null;
}

function notePickUp(key: string, at: { x: number; y: number }) {
    pointer.y = at.y;
    Object.assign(picked, { key, x: at.x, top: shownRow(key)?.getBoundingClientRect().top ?? 0, onDrag: 0, reach: 0 });
}

// The chip is set down where the row was as dnd-kit first measured it (its box's top), which may be before or after
// the pickup moved the row (the touch tip going, the feed lists folding). The drag is held to where the row was picked
// up, so the chip stays under the pointer and the drop is found from the pointer too: aim at a row, it lands there.
// (Let go where it was picked up, it stays: see onDragEnd.)
function noteShift(): boolean {
    const box = document.querySelector<HTMLElement>('.drag-chip')?.parentElement;

    if (!box?.style.top)
        return false;

    const chip = box.firstElementChild as HTMLElement | null;

    picked.onDrag = picked.top - parseFloat(box.style.top);
    // A short name's chip ends before where the row was grabbed: it moves right so the grab stays inside it.
    picked.reach = chip ? Math.max(0, picked.x - parseFloat(box.style.left) - (chip.offsetWidth - CHIP_GRAB_ROOM)) : 0;

    return true;
}

// How the last drag ended, for its announcement (read after onDragEnd).
const ended = { isInPlace: false };

function noteEnd(isInPlace: boolean): boolean {
    ended.isInPlace = isInPlace;

    return isInPlace;
}

// How far from where it was picked up a row can be let go and still count as not moved.
const IN_PLACE_PX = 12;

function trackPointer(event: MouseEvent | TouchEvent) {
    pointer.y = 'touches' in event ? (event.touches[0]?.clientY ?? pointer.y) : event.clientY;
}

// A row as drawn now (the panel and the drawer both draw the list; the one on screen counts).
function shownRow(key: string): HTMLElement | undefined {
    return Array.from(document.querySelectorAll<HTMLElement>(`[data-row-key="${window.CSS.escape(key)}"]`)).find((row) => row.checkVisibility());
}

// The row is a link: the click that comes with letting go of the button would open it (dnd-kit only stops its
// propagation). A drop ends the drag with that release; Escape ends it while the button is still down, and the click
// comes whenever it is let go. So the click is blocked from the pickup until a moment after the release, whichever
// comes first; the function returned is called as the drag ends.
function blockReleaseClick(): () => void {
    let isReleased = false;
    const release = () => {
        isReleased = true;
    };
    const unblock = () =>
        setTimeout(() => {
            document.removeEventListener('click', preventClick, { capture: true });
            document.removeEventListener('mousedown', preventClick, { capture: true });
            document.removeEventListener('pointerup', release, { capture: true });
            document.removeEventListener('pointercancel', release, { capture: true });
        }, RELEASE_CLICK_MS);

    // A touch release's tap also brings a mousedown, which would focus the row now under the finger.
    document.addEventListener('click', preventClick, { capture: true });
    document.addEventListener('mousedown', preventClick, { capture: true });
    document.addEventListener('pointerup', release, { capture: true });
    document.addEventListener('pointercancel', release, { capture: true });

    return () => {
        if (isReleased) {
            unblock();

            return;
        }

        document.addEventListener('pointerup', unblock, { capture: true, once: true });
        document.addEventListener('pointercancel', unblock, { capture: true, once: true });
    };
}

// The list scrolls only with the pointer close to its top or bottom edge (dnd-kit's default reaches a fifth of the way
// in, which moves the last rows out from under a pointer held still over them).
const AUTO_SCROLL = { threshold: { x: 0, y: 0.08 } };

// The release's click follows it within the same input; this leaves it room.
const RELEASE_CLICK_MS = 50;

// Once the drag's end is drawn, focus goes back to the row picked up, unless something else has it (a move hands it to
// the row's new place itself).
function refocusIfLost(key: string) {
    requestAnimationFrame(() => {
        if (document.activeElement !== document.body)
            return;

        shownRow(key)?.querySelector<HTMLElement>(ROW_LINK)?.focus();
    });
}

// A feed's chip rides just under the pointer, so the category row it would land on stays in view, lit.
// Near the screen's foot, where it would run off, it rides just above instead.
const BELOW_THE_POINTER: Modifier = ({ transform, draggingNodeRect: rect }) => {
    if (!rect)
        return transform;

    // The chip as drawn may be taller than the row it was measured from (a long name, then where it would go).
    const height = document.querySelector<HTMLElement>('.drag-chip')?.offsetHeight ?? rect.height;
    const below = transform.y + CHIP_OFFSET;
    const runsOff = rect.top + below + height > window.innerHeight - SCREEN_MARGIN;
    // Flipped, its foot sits just above the pointer (the chip is set down at the box's top, so its move is measured from it).
    const above = pointer.y - CHIP_OFFSET / 3 - height - rect.top;

    return { ...transform, y: runsOff ? above : below };
};

const CHIP_OFFSET = 36;

// Hands the area a way to measure the drop places again (dnd-kit measures them once, at the pickup), for a pickup that
// changes the layout after it.
function MeasureAgain({ onReady }: { onReady: (measure: () => void) => void }) {
    const { droppableContainers, measureDroppableContainers } = useDndContext();

    useEffect(() => {
        onReady(() => measureDroppableContainers(droppableContainers.getEnabled().map((entry) => entry.id)));
    }, [onReady, droppableContainers, measureDroppableContainers]);

    return null;
}

// The chip stays on screen, where a pointer or a thumb near an edge would carry it off, so what's carried can still be
// read; its left and top edges win on a screen too small for both. It is measured where the overlay sets it down (its
// box's top and left) at the chip's own size: the box measured at the pickup may be from before the feed lists folded,
// and the chip grows a line for where the row would go.
const ON_SCREEN: Modifier = ({ transform, draggingNodeRect }) => {
    // Nothing carried (as in the server's render, which runs this too): nothing to hold on screen.
    if (!draggingNodeRect)
        return transform;

    const chip = document.querySelector<HTMLElement>('.drag-chip');
    const box = chip?.parentElement;
    const rect = chip && box?.style.top
        ? { left: parseFloat(box.style.left), top: parseFloat(box.style.top), width: chip.offsetWidth, height: chip.offsetHeight }
        : draggingNodeRect;

    if (!rect)
        return transform;

    const right = window.innerWidth - SCREEN_MARGIN - (rect.left + rect.width);
    const bottom = window.innerHeight - SCREEN_MARGIN - (rect.top + rect.height);

    return {
        ...transform,
        x: Math.max(SCREEN_MARGIN - rect.left, Math.min(transform.x, right)),
        y: Math.max(SCREEN_MARGIN - rect.top, Math.min(transform.y, bottom)),
    };
};

const SCREEN_MARGIN = 8;

const AT_THE_PICKUP: Modifier = ({ transform }) => ({ ...transform, x: transform.x + picked.reach });

const SETTLE_FRAMES = 5;

// How far inside the chip's end the grab point is kept.
const CHIP_GRAB_ROOM = 24;

// On the drag itself (see noteShift), so the chip and the drop both follow the pointer from where the row was grabbed.
const AT_THE_ROW: Modifier = ({ transform }) => ({ ...transform, y: transform.y + picked.onDrag });

const HELD_AT_PICKUP = [AT_THE_ROW];

const FEED_CHIP = [AT_THE_PICKUP, BELOW_THE_POINTER, ON_SCREEN];

const ROW_CHIP = [AT_THE_PICKUP, ON_SCREEN];

// dnd-kit draws instructions for its keyboard drag, which the rows don't use (their keys are Alt+↑/↓ and the menus, in
// the list's own description and each row's aria-keyshortcuts), so its text is left empty rather than unreferenced.
const NO_INSTRUCTIONS = { draggable: '' };

const name = (source: { data: { current?: unknown } }) => dataOf(source)?.row.name ?? 'The row';

// A blocked drag holds still and says nothing; the sort menu says why.
const ANNOUNCEMENTS: Announcements = {
    onDragStart: ({ active }) => (dataOf(active)?.blocked ? undefined : `Picked up ${name(active)}.`),
    onDragOver: ({ active, over }) => {
        const target = over?.data.current as (RowData & { sortable?: { index: number; items: unknown[] } }) | undefined;
        const isPin = dataOf(active)?.group === 'pinned';

        // Over its own place, as it is the moment it's picked up: "Picked up …" stays.
        if (!target || over?.id === active.id)
            return undefined;

        if (zoneOf(over) === 'pin' || (!isPin && target.group === 'pinned'))
            return 'Over Pinned, to pin it.';

        if (zoneOf(over) === 'unpin')
            return 'Below Pinned, to unpin it.';

        if (target.accepts)
            return isFeed(dataOf(active)) ? `Over ${target.row.name}.` : undefined;

        return target.sortable ? `Place ${target.sortable.index + 1} of ${target.sortable.items.length}.` : undefined;
    },
    // A move is announced by the shell (a reorder's place, a filed feed's toast), so a drop only clears "Over …", which
    // would otherwise be left behind (an empty string clears it; nothing leaves it).
    onDragEnd: ({ active, over }) => (dataOf(active)?.blocked || (over && over.id !== active.id && !ended.isInPlace) ? '' : `${name(active)} stays where it was.`),
    onDragCancel: ({ active }) => (dataOf(active)?.blocked ? '' : `${name(active)} stays where it was.`),
};

// The real thing, for the signed-in shell to provide (ArrangeKitContext).
export const DRAG_KIT: ArrangeKit = { Area: ArrangeArea, Group: SortableGroup, useSortableRow, useFeedRow, useDropRow, useZone };
