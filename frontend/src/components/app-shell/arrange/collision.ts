// Where a dragged row would land: dnd-kit's collision detection for the sidebar's groups, read from the pointer and the
// rows' boxes.

import { pointerWithin, type CollisionDetection } from '@dnd-kit/core';
import type { ShellCategory } from '../nav-entries';
import type { ArrangeGroup, DropZoneName } from './arrange-kit';

// `accepts`: a category's own row, which a feed can be dropped on; `from`, a dragged feed's category row; `blocked`, a
// category under another sort, whose drag holds still.
export interface RowData { group: ArrangeGroup; row: ShellCategory; accepts: boolean; from?: string; blocked?: boolean }

// What a dragged or hovered row carries (dnd-kit types it as unknown).
export function dataOf(source: { data: { current?: unknown } } | null | undefined): RowData | undefined {
    return source?.data.current as RowData | undefined;
}

// Pinned or the area below it, as a drop target (a droppable's data carries the zone).
export function zoneOf(source: { data: { current?: unknown } } | null | undefined): DropZoneName | undefined {
    return (source?.data.current as { zone?: DropZoneName } | undefined)?.zone;
}

// A feed, under its category or pinned (a pin with a letter tile): either can be filed under another category.
export function isFeed(data: RowData | undefined): boolean {
    return data?.group === 'feeds' || (data?.group === 'pinned' && Boolean(data.row.tile));
}

// Inside Pinned, a pin takes the place nearest it among the pins, and a category or feed from below is pinned beside the
// nearest pin (or onto an empty Pinned's band). Below Pinned, a feed (pinned or not) lands on the category row under the
// pointer (never the one it is in), a pinned row otherwise unpins, and a category takes the place nearest it among the
// categories.
export const detect: CollisionDetection = (args) => {
    const active = dataOf(args.active);

    if (!active || active.blocked || (isFeed(active) && isOverStrip(args)))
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

// The pointer is on the phone drawer's logo strip or account row (shell-nav.tsx): the list goes on under them, so the row
// there can't be seen, and a feed must not be filed under it. The chip lets the pointer through to what is below it.
function isOverStrip({ pointerCoordinates }: Parameters<CollisionDetection>[0]): boolean {
    return Boolean(pointerCoordinates && document.elementFromPoint(pointerCoordinates.x, pointerCoordinates.y)?.closest('[data-over-list]'));
}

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
