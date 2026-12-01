'use client';

// What the category list needs to let rows be dragged, behind a context, so the drag code (dnd-kit) ships only where a
// shell provides it: the signed-in reader's (`DRAG_KIT` in sidebar-arrange). Without it, as for a guest, rows hold
// still and the list carries none of that code.

import type { DraggableSyntheticListeners } from '@dnd-kit/core';
import { createContext, type ComponentType, type CSSProperties, type ReactNode } from 'react';
import type { ShellCategory } from './nav-entries';

export type ArrangeGroup = 'pinned' | 'categories' | 'feeds';

// What the list can arrange now, and what a move does. `to` is a step from Alt+↑/↓ or the place a drag dropped it at.
export type Arrange = {
    pinned: boolean;
    categories: boolean;
    onMove: (row: ShellCategory, group: 'pinned' | 'categories', to: 'up' | 'down' | number) => void;
    onDropFeed: (feed: ShellCategory, category: ShellCategory) => void;
    // Alt+↑/↓ on a category while another sort orders the list: say why nothing moved, and how to move it.
    onBlockedMove?: (row: ShellCategory) => void;
};

// `attach` goes on the row's element (as its ref); `drag`, where the row can be dragged, on its link, so the whole row
// picks it up. `isBlocked`: a category under another sort, whose drag only says why it can't move (no grip, no chip).
export type ArrangeRow = {
    attach: (node: HTMLElement | null) => void;
    style: CSSProperties | undefined;
    drag: DraggableSyntheticListeners;
    isBlocked?: boolean;
    isDragSource: boolean;
    isDropTarget: boolean;
};

export type ArrangeKit = {
    Area: ComponentType<{ arrange: Arrange | undefined; children: ReactNode }>;
    Group: ComponentType<{ group: 'pinned' | 'categories'; keys: string[]; children: ReactNode }>;
    // `blocked`: it can't move now (another sort orders the list), and a drag says so.
    useSortableRow: (group: 'pinned' | 'categories', row: ShellCategory, canDrag: boolean, blocked?: boolean) => ArrangeRow;
    // `from`: the row of the category the feed is in now, which it isn't offered as a place to go.
    useFeedRow: (feed: ShellCategory, canDrag: boolean, from: string) => ArrangeRow;
    useDropRow: (row: ShellCategory) => Pick<ArrangeRow, 'attach' | 'isDropTarget'>;
};

// Unique across the list: a pinned feed also has a row under its category.
export function rowKey(group: ArrangeGroup | 'built-in', href: string): string {
    return `${group}:${href}`;
}

const STILL_ROW: ArrangeRow = { attach: () => {}, style: undefined, drag: undefined, isDragSource: false, isDropTarget: false };

const STILL: ArrangeKit = {
    Area: ({ children }) => children,
    Group: ({ children }) => children,
    useSortableRow: () => STILL_ROW,
    useFeedRow: () => STILL_ROW,
    useDropRow: () => STILL_ROW,
};

export const ArrangeKitContext = createContext<ArrangeKit>(STILL);
