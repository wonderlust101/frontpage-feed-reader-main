'use client';

// Drag to arrange the sidebar: pins among pins, categories among categories (only in Your order), and a feed onto a
// category row to move it there. A drag starts only from a row's grip, so a tap or a scroll never starts one. While a
// feed is dragged, the category under the pointer lights in its field with an ink ring and a chip names the move
// ("Sidebar.io → Film and television"); nothing opens or folds, and feed rows never take a drop. Each step is announced.
// With a keyboard the same moves are Alt+↑/↓ and the rows' Reorder › and Move to category › menus.

import {
    closestCenter,
    DndContext,
    DragOverlay,
    PointerSensor,
    pointerWithin,
    useDndContext,
    useDraggable,
    useDroppable,
    useSensor,
    useSensors,
    type Announcements,
    type CollisionDetection,
    type DragEndEvent,
    type Modifier,
    type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useId, useState, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { rowKey, type Arrange, type ArrangeGroup, type ArrangeKit, type ArrangeRow } from './arrange-kit';
import type { ShellCategory } from './nav-entries';
import { FeedTile } from './nav-row';

// `accepts`: a category's own row, which a feed can be dropped on; `from`, a dragged feed's category row.
type RowData = { group: ArrangeGroup; row: ShellCategory; accepts: boolean; from?: string };

// What a dragged or hovered row carries (dnd-kit types it as unknown).
function dataOf(source: { data: { current?: unknown } } | null | undefined): RowData | undefined {
    return source?.data.current as RowData | undefined;
}

// A feed lands on the category row under the pointer (never the one it is in); a pin or category takes the place nearest
// it among its own group.
const detect: CollisionDetection = (args) => {
    const active = dataOf(args.active);

    if (active?.group === 'feeds') {
        const targets = args.droppableContainers.filter((entry) => dataOf(entry)?.accepts && dataOf(entry)?.row.href !== active.from);

        return pointerWithin({ ...args, droppableContainers: targets });
    }

    return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((entry) => dataOf(entry)?.group === active?.group) });
};

export function ArrangeArea({ arrange, children }: { arrange: Arrange | undefined; children: ReactNode }) {
    // dnd-kit numbers its ids with a counter, which differs between the server and the browser; a React id doesn't.
    const id = useId();
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
    const [dragged, setDragged] = useState<RowData | null>(null);
    // The announcements' live region sits in the list, not at the end of <body>: in the phone drawer (a modal dialog)
    // the rest of the page is inert, and a region there would never be read.
    const [regionHost, setRegionHost] = useState<HTMLElement | null>(null);

    function onDragStart({ active }: DragStartEvent) {
        setDragged(dataOf(active) ?? null);
    }

    function onDragEnd({ active, over }: DragEndEvent) {
        setDragged(null);

        const from = dataOf(active);
        const to = over?.data.current as (RowData & { sortable?: { index: number } }) | undefined;

        if (!arrange || !from || !to || active.id === over?.id)
            return;

        if (from.group === 'feeds' && to.accepts)
            arrange.onDropFeed(from.row, to.row);
        else if (from.group !== 'feeds' && to.group === from.group && to.sortable)
            arrange.onMove(from.row, from.group, to.sortable.index);
    }

    return (
        <div ref={setRegionHost}>
            <DndContext
                id={id}
                sensors={sensors}
                collisionDetection={detect}
                onDragStart={onDragStart}
                onDragEnd={onDragEnd}
                onDragCancel={() => setDragged(null)}
                accessibility={{ announcements: ANNOUNCEMENTS, container: regionHost ?? undefined, screenReaderInstructions: { draggable: INSTRUCTIONS } }}
            >
                {children}
                {/* No drop animation: the row is already in its new place, and a glide back would read as a refusal. */}
                <DragOverlay dropAnimation={null} modifiers={dragged?.group === 'feeds' ? [BELOW_THE_POINTER] : undefined}>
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
export function useSortableRow(group: 'pinned' | 'categories', row: ShellCategory, canDrag: boolean): ArrangeRow {
    const data: RowData = { group, row, accepts: false };
    const sortable = useSortable({ id: rowKey(group, row.href), data, disabled: { draggable: !canDrag, droppable: false } });
    const { setActivatorNodeRef, listeners, attributes } = sortable;

    return {
        attach: sortable.setNodeRef,
        style: { transform: CSS.Translate.toString(sortable.transform), transition: sortable.transition },
        grip: canDrag ? <Grip label={`Reorder ${row.name}`} handle={setActivatorNodeRef} listeners={listeners} attributes={attributes} /> : null,
        isDragSource: sortable.isDragging,
        isDropTarget: false,
    };
}

// A feed under its category: dragged onto another category row to move it there.
export function useFeedRow(feed: ShellCategory, canDrag: boolean, from: string): ArrangeRow {
    const data: RowData = { group: 'feeds', row: feed, accepts: false, from };
    const draggable = useDraggable({ id: rowKey('feeds', feed.href), data, disabled: !canDrag });
    const { setActivatorNodeRef, listeners, attributes } = draggable;
    const grip = canDrag ? <Grip label={`Move ${feed.name}`} handle={setActivatorNodeRef} listeners={listeners} attributes={attributes} /> : null;

    return { attach: draggable.setNodeRef, style: undefined, grip, isDragSource: draggable.isDragging, isDropTarget: false };
}

// A category's own row (or Uncategorized's): where a dragged feed lands.
export function useDropRow(row: ShellCategory): Pick<ArrangeRow, 'attach' | 'isDropTarget'> {
    const droppable = useDroppable({ id: rowKey('feeds', `into:${row.href}`), data: { group: 'feeds', row, accepts: true } satisfies RowData });
    const isFeedOver = droppable.isOver && dataOf(droppable.active)?.group === 'feeds';

    return { attach: droppable.setNodeRef, isDropTarget: isFeedOver };
}

type GripProps = {
    label: string;
    // The drag's handle element is set through this (a callback ref).
    handle: (node: HTMLElement | null) => void;
} & Pick<ReturnType<typeof useDraggable>, 'listeners' | 'attributes'>;

// The handle a drag starts from. It is no tab stop: the row is (keyboard moves are Alt+↑/↓ and the menus). It doesn't
// scroll the page on touch (touch-none), so a drag that starts on it moves the row, never the list.
function Grip({ label, handle, listeners, attributes }: GripProps) {
    return (
        <button
            type="button"
            ref={handle}
            {...attributes}
            {...listeners}
            tabIndex={-1}
            aria-label={label}
            className="grid size-full cursor-grab touch-none place-items-center rounded-toggle text-muted hover:text-ink active:cursor-grabbing"
        >
            <Icon name="reorder" size="inline" />
        </button>
    );
}

// What follows the pointer: the row's name, and for a feed, where it would go.
function DragChip({ dragged }: { dragged: RowData }) {
    const { over } = useDndContext();
    const target = dataOf(over)?.accepts ? dataOf(over)!.row : null;
    const { row } = dragged;

    return (
        <div className="flex w-max max-w-80 cursor-grabbing items-center gap-2.5 rounded-control border-[1.5px] border-control-edge bg-workspace px-3 py-2 text-ui font-semibold text-ink">
            {row.tile ? <FeedTile initial={row.tile} color={row.color} /> : <span aria-hidden="true" className="field-dot fill-edge size-3 flex-none rounded-full" style={{ background: row.color }} />}
            <span className="truncate">{row.name}</span>
            {dragged.group === 'feeds' && target && (
                <span className="flex min-w-0 items-center gap-1.5 font-medium text-ink-2">
                    <Icon name="next" size="inline" className="flex-none" />
                    <span className="truncate">{target.name}</span>
                </span>
            )}
        </div>
    );
}

// A feed's chip rides just under the pointer, so the category row it would land on stays in view, lit.
const BELOW_THE_POINTER: Modifier = ({ transform }) => ({ ...transform, y: transform.y + 36 });

const INSTRUCTIONS = 'With a keyboard, move a row with Alt and the up or down arrow, or with its Reorder menu; move a feed with its Move to category menu.';

const name = (source: { data: { current?: unknown } }) => dataOf(source)?.row.name ?? 'The row';

const ANNOUNCEMENTS: Announcements = {
    onDragStart: ({ active }) => `Picked up ${name(active)}.`,
    onDragOver: ({ active, over }) => {
        const target = over?.data.current as (RowData & { sortable?: { index: number; items: unknown[] } }) | undefined;

        if (!target)
            return undefined;

        if (dataOf(active)?.group === 'feeds')
            return target.accepts ? `Over ${target.row.name}.` : undefined;

        return target.sortable ? `Place ${target.sortable.index + 1} of ${target.sortable.items.length}.` : undefined;
    },
    // A feed's move is announced by its toast, with Undo.
    onDragEnd: ({ active, over }) => {
        if (dataOf(active)?.group === 'feeds')
            return over ? undefined : `${name(active)} stays where it was.`;

        const target = over?.data.current as (RowData & { sortable?: { index: number } }) | undefined;

        return target?.sortable ? `${name(active)} moved to place ${target.sortable.index + 1}.` : `${name(active)} stays where it was.`;
    },
    onDragCancel: ({ active }) => `${name(active)} stays where it was.`,
};

// The real thing, for the signed-in shell to provide (ArrangeKitContext).
export const DRAG_KIT: ArrangeKit = { Area: ArrangeArea, Group: SortableGroup, useSortableRow, useFeedRow, useDropRow };
