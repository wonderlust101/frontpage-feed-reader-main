'use client';

// The kit's row hooks as fixed functions, so the React Compiler can compile the rows that call them: each calls the hook
// of the kit the shell provides, which a page sets once and never swaps. No dnd-kit here, so guests still load none.

import { use } from 'react';
import type { ShellCategory } from '../../nav-entries';
import { ArrangeKitContext, type ArrangeRow, type DropZone, type DropZoneName } from '../arrange-kit';

export function useSortableRow(group: 'pinned' | 'categories', row: ShellCategory, canDrag: boolean, blocked?: boolean, from?: string): ArrangeRow {
    return use(ArrangeKitContext).useSortableRow(group, row, canDrag, blocked, from);
}

export function useFeedRow(feed: ShellCategory, canDrag: boolean, from: string): ArrangeRow {
    return use(ArrangeKitContext).useFeedRow(feed, canDrag, from);
}

export function useDropRow(row: ShellCategory): Pick<ArrangeRow, 'attach' | 'isDropTarget'> {
    return use(ArrangeKitContext).useDropRow(row);
}

export function useZone(zone: DropZoneName): DropZone {
    return use(ArrangeKitContext).useZone(zone);
}
