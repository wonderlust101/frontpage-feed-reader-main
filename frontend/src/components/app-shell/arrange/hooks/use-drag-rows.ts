'use client';

// How a row takes part in a drag: a sortable pin or category, a draggable feed, a category row a feed drops on, and the
// zones that pin and unpin.

import { useDraggable, useDroppable } from '@dnd-kit/core';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { use } from 'react';
import { rowId, type ShellCategory } from '../../nav-entries';
import { PinContext } from '../arrange-area';
import { rowKey, type ArrangeRow, type DropZone, type DropZoneName } from '../arrange-kit';
import { dataOf, isFeed, type RowData } from '../collision';

// Rows making room for a carried one: quicker than dnd-kit's 250ms ease, on the app's ease-out.
// dnd-kit writes this into a CSS transition, so the token applies as it is.
const MAKE_ROOM = { duration: 150, easing: 'var(--ease-out)' };

// A pin or a category, sortable within its group when `canDrag`. It moves with what it holds (a category's feeds), so
// its element is the whole block; a feed lands on its row alone (useDropRow).
export function useSortableRow(group: 'pinned' | 'categories', row: ShellCategory, canDrag: boolean, blocked = false, from?: string): ArrangeRow {
    const data: RowData = { group, row, accepts: false, blocked, from };
    const disabled = { draggable: !canDrag && !blocked, droppable: false };
    const sortable = useSortable({ id: rowKey(group, rowId(row)), data, disabled, transition: MAKE_ROOM });
    const { slot, isPinning } = use(PinContext);
    const pinSlot = slot?.key === rowKey(group, rowId(row)) ? (slot.after ? 'after' : 'before') : undefined;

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
    const draggable = useDraggable({ id: rowKey('feeds', rowId(feed)), data, disabled: !canDrag });
    const drag = canDrag ? draggable.listeners : undefined;
    const { isPinning } = use(PinContext);

    return { attach: draggable.setNodeRef, style: undefined, drag, isDragSource: draggable.isDragging && !isPinning, isDropTarget: false };
}

// A category's own row (or Uncategorized's): where a dragged feed lands.
export function useDropRow(row: ShellCategory): Pick<ArrangeRow, 'attach' | 'isDropTarget'> {
    const droppable = useDroppable({ id: rowKey('feeds', `into:${rowId(row)}`), data: { group: 'feeds', row, accepts: true } satisfies RowData });
    const isFeedOver = droppable.isOver && isFeed(dataOf(droppable.active));

    return { attach: droppable.setNodeRef, isDropTarget: isFeedOver };
}

// Pinned, to pin a row from below it, or the area below it, to unpin a pin.
export function useZone(zone: DropZoneName): DropZone {
    const droppable = useDroppable({ id: `zone:${zone}`, data: { zone } });
    const active = dataOf(droppable.active);
    const isShown = zone === 'pin' ? Boolean(active && !active.blocked && active.group !== 'pinned') : active?.group === 'pinned';
    const { slot } = use(PinContext);

    return { attach: droppable.setNodeRef, isShown, isOver: droppable.isOver, isAimingAmongPins: zone === 'pin' && slot !== null };
}
