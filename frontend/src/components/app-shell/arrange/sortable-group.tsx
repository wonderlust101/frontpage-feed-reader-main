'use client';

import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import type { ReactNode } from 'react';

// One group's rows, in their order (row keys): the pins, or the categories.
export function SortableGroup({ group, keys, children }: { group: 'pinned' | 'categories'; keys: string[]; children: ReactNode }) {
    return (
        <SortableContext id={group} items={keys} strategy={verticalListSortingStrategy}>
            {children}
        </SortableContext>
    );
}
