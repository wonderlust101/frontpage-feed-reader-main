'use client';

// What the category list needs to drag rows, behind a context: only a shell that provides it (the signed-in reader's
// DRAG_KIT) has rows that move. A guest's hold still, though the code comes along: both shells ship together (FRR-133).

import type { DraggableSyntheticListeners } from '@dnd-kit/core';
import { createContext, type ComponentType, type CSSProperties, type ReactNode } from 'react';
import type { ShellCategory } from '../nav-entries';

export type ArrangeGroup = 'pinned' | 'categories' | 'feeds';

export type RowGroup = ArrangeGroup | 'built-in';

// What the list can arrange now, and what a move does. `to` is a step from Alt+↑/↓ or the place a drag dropped it at.
export interface Arrange {
    pinned: boolean;
    categories: boolean;
    onMove: (row: ShellCategory, group: 'pinned' | 'categories', to: 'up' | 'down' | number) => void;
    onDropFeed: (feed: ShellCategory, category: ShellCategory) => void;
    // A category or feed dropped into Pinned, at `index` among the pins; a pinned row dropped below Pinned.
    onPin: (row: ShellCategory, index: number) => void;
    onUnpin: (row: ShellCategory) => void;
    // A row picked up to be moved (not a drag that holds still under another sort); true when it changed the layout (the
    // drop places are then measured again).
    onPickUp?: () => boolean;
}

// `attach` goes on the row's element (as its ref); `drag`, where the row can be dragged, on its link, so the whole row
// picks it up. `isBlocked`: a category under another sort, whose drag holds still (no grip, no chip): the sort menu is
// where the reader finds out why.
export interface ArrangeRow {
    attach: (node: HTMLElement | null) => void;
    style: CSSProperties | undefined;
    drag: DraggableSyntheticListeners;
    isBlocked?: boolean;
    // A row from below Pinned would be pinned just above or below this pin (a dashed slot opens there).
    pinSlot?: 'before' | 'after';
    // This category is being carried into Pinned, so its place in the list closes up.
    isLeaving?: boolean;
    isDragSource: boolean;
    isDropTarget: boolean;
}

export interface ArrangeKit {
    Area: ComponentType<{ arrange: Arrange | undefined; children: ReactNode }>;
    Group: ComponentType<{ group: 'pinned' | 'categories'; keys: string[]; children: ReactNode }>;
    // `blocked`: it can't move now (another sort orders the list), so a drag holds still. `from`: a pinned feed's category
    // row, which it isn't offered as a place to be filed.
    useSortableRow: (group: 'pinned' | 'categories', row: ShellCategory, canDrag: boolean, blocked?: boolean, from?: string) => ArrangeRow;
    // `from`: the row of the category the feed is in now, which it isn't offered as a place to go.
    useFeedRow: (feed: ShellCategory, canDrag: boolean, from: string) => ArrangeRow;
    useDropRow: (row: ShellCategory) => Pick<ArrangeRow, 'attach' | 'isDropTarget'>;
    // Pinned ("pin": drop a row there to pin it) or the area below it ("unpin": drop a pin there to unpin it).
    // `isShown`: a drag that would use the zone is under way (so an empty Pinned can draw a place to drop).
    useZone: (zone: DropZoneName) => DropZone;
}

export type DropZoneName = 'pin' | 'unpin';

// `isAimingAmongPins`: a row from below is over a pin, so the dashed place among the pins is where it lands.
export interface DropZone { attach: (node: HTMLElement | null) => void; isShown: boolean; isOver: boolean; isAimingAmongPins: boolean }

// Unique across the list: a pinned feed also has a row under its category. `id` is the row's rowId.
export function rowKey(group: RowGroup, id: string): string {
    return `${group}:${id}`;
}

const STILL_ROW: ArrangeRow = { attach: () => {}, style: undefined, drag: undefined, isDragSource: false, isDropTarget: false };

const NO_ZONE: DropZone = { attach: () => {}, isShown: false, isOver: false, isAimingAmongPins: false };

const STILL: ArrangeKit = {
    Area: ({ children }) => children,
    Group: ({ children }) => children,
    useSortableRow: () => STILL_ROW,
    useFeedRow: () => STILL_ROW,
    useDropRow: () => STILL_ROW,
    useZone: () => NO_ZONE,
};

export const ArrangeKitContext = createContext<ArrangeKit>(STILL);
