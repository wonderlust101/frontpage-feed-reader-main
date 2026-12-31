'use client';

// Drag to arrange the sidebar with dnd-kit: pins and categories reorder, a feed drops onto a category, rows drag into
// or out of Pinned. docs/interface.md, "The sidebar", describes each move; every step is announced.

import {
    DndContext,
    DragOverlay,
    MouseSensor,
    TouchSensor,
    useDndContext,
    useSensor,
    useSensors,
    type DragEndEvent,
    type DragMoveEvent,
    type DragStartEvent,
    type DropAnimation,
    type UniqueIdentifier,
} from '@dnd-kit/core';
import { getEventCoordinates } from '@dnd-kit/utilities';
import { createContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ROW_LINK, scrollerOf } from '../row-focus';
import { ANNOUNCEMENTS, NO_INSTRUCTIONS } from './announcements';
import type { Arrange } from './arrange-kit';
import { FEED_CHIP, HELD_AT_PICKUP, ROW_CHIP } from './chip-modifiers';
import { dataOf, detect, isFeed, zoneOf, type RowData } from './collision';
import { DragChip } from './drag-chip';
import { blockReleaseClick, IN_PLACE_PX, keepEscapeForDrag, noteEnd, notePickUp, noteShift, onRelease, picked, pointer, refocusIfLost, shownRow, trackPointer } from './drag-session';
import { isMotionReduced } from '@/lib/preferences/reduced-motion';
import { tokenEasing } from '@/lib/token-easing';

// Where a row from below Pinned would land: just before or after this pin (its row key).
interface PinSlot { key: string; after: boolean }

// `isPinning`: a row from below is over Pinned, so the one dashed slot is the place among the pins: a category's own row
// closes up (it leaves the list once pinned) and a feed's looks as it is (it stays under its category).
export const PinContext = createContext<{ slot: PinSlot | null; isPinning: boolean }>({ slot: null, isPinning: false });

export function ArrangeArea({ arrange, children }: { arrange: Arrange | undefined; children: ReactNode }) {
    // dnd-kit numbers its ids with a counter, which differs between the server and the browser; a React id doesn't.
    const id = useId();
    const sensors = useSensors(
        useSensor(MouseSensor, MOUSE_PICKUP),
        useSensor(TouchSensor, TOUCH_PICKUP),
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
    // Stops waiting for the release of the drag in progress (see onRelease). null: there is none.
    const stopHearingRelease = useRef<(() => void) | null>(null);

    // However a drag ends (a drop, a release in place, Escape), the row it picked up had focus and was hidden while
    // carried, which took the focus away: it goes back to the row, unless a move puts it somewhere else.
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
        stopHearingRelease.current?.();
        stopHearingRelease.current = null;
        window.removeEventListener('keydown', keepEscapeForDrag, { capture: true });
        window.removeEventListener('mousemove', trackPointer, { capture: true });
        window.removeEventListener('touchmove', trackPointer, { capture: true });
        refocusIfLost(String(active.id));
    }

    function onDragStart({ active, activatorEvent }: DragStartEvent) {
        const data = dataOf(active);

        // Under another sort a category can't move: its drag carries nothing.
        setDragged(data && !data.blocked ? data : null);

        // Drawn away with the pickup rather than at the drop, where nothing could make up for the rows it moves: the chip's
        // hold takes in the shift (as with the folding feed lists), and the drop places are measured again once it's drawn.
        // A row from below Pinned opens Pinned's drop slot as it's picked up, which shifts the rows the same way.
        const isTipGone = Boolean(data && !data.blocked && arrange?.onPickUp?.());
        const isChanged = isTipGone || Boolean(data && !data.blocked && data.group !== 'pinned');

        requestAnimationFrame(() => settleAfterPickUp(isChanged));

        unblockClick.current = blockReleaseClick();
        window.addEventListener('keydown', keepEscapeForDrag, { capture: true });
        notePickUp(String(active.id), getEventCoordinates(activatorEvent) ?? { x: 0, y: 0 });
        window.addEventListener('mousemove', trackPointer, { capture: true, passive: true });
        window.addEventListener('touchmove', trackPointer, { capture: true, passive: true });
        // Still there after dnd-kit's own end: it wasn't told.
        stopHearingRelease.current = onRelease(() => stopHearingRelease.current && onDragDone({ active }));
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
            // Over a pin, beside it; anywhere else in Pinned, at the slot after the last pin.
            arrange.onPin(from.row, to?.sortable ? to.sortable.index + (slot?.after ? 1 : 0) : Infinity);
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
                {/* The chip lands where it was let go (the row is already in its new place, and a glide back would read as a
                    refusal): it untilts with one small settle and fades onto the row. */}
                {/* The chip lets the wheel through to the list under it (the drag follows the pointer on the page). */}
                <DragOverlay dropAnimation={CHIP_LANDS} modifiers={dragged?.group === 'feeds' ? FEED_CHIP : ROW_CHIP} className="pointer-events-none">
                    {dragged && <DragChip dragged={dragged} />}
                </DragOverlay>
            </DndContext>
        </div>
    );
}

// The chip's −2° (on .drag-chip) is cancelled by turning its holder +2°, overshooting a degree first; under reduced
// motion it only fades.
const CHIP_LANDS: DropAnimation = {
    duration: 180,
    // The token's curve, read as dnd-kit starts the drop (Web Animations can't take var()).
    get easing() {
        return tokenEasing('out');
    },
    // dnd-kit hides the dropped row while the chip lands by default; here the row shows through the fading chip.
    sideEffects: null,
    keyframes: ({ transform: { initial } }) => {
        const at = `translate3d(${initial.x}px, ${initial.y}px, 0)`;

        if (isMotionReduced())
            return [{ transform: at, opacity: 1 }, { transform: at, opacity: 0 }];

        return [
            { transform: `${at} rotate(0deg)`, opacity: 1 },
            { transform: `${at} rotate(3deg)`, opacity: 1, offset: 0.6 },
            { transform: `${at} rotate(2deg)`, opacity: 0 },
        ];
    },
};

// Made once, so the sensors and every row's drag listeners stay the same object from one render to the next.
const MOUSE_PICKUP = { activationConstraint: { distance: 6 } };

const TOUCH_PICKUP = { activationConstraint: { delay: 250, tolerance: 8 } };

// The list scrolls only with the pointer close to its top or bottom edge (dnd-kit's default reaches a fifth of the way
// in, which moves the last rows out from under a pointer held still over them).
const AUTO_SCROLL = { threshold: { x: 0, y: 0.08 } };

const SETTLE_FRAMES = 5;

// Hands the area a way to measure the drop places again (dnd-kit measures them once, at the pickup), for a pickup that
// changes the layout after it.
function MeasureAgain({ onReady }: { onReady: (measure: () => void) => void }) {
    const { droppableContainers, measureDroppableContainers } = useDndContext();

    useEffect(() => {
        onReady(() => measureDroppableContainers(droppableContainers.getEnabled().map((entry) => entry.id)));
    }, [onReady, droppableContainers, measureDroppableContainers]);

    return null;
}
