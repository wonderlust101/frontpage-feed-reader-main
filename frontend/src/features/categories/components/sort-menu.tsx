'use client';

// ⇅ at the sidebar's Categories label: Your order, Most or Fewest unread, A–Z or Z–A, as a compact menu headed "Sort
// categories". Your order says how to set it (a drag with a mouse; press and hold on a touch screen), which the sidebar
// itself doesn't, so the hint is there only when someone goes looking for the order.

import { RowActions, type RowAction } from '@/components/app-shell/row-actions';
import { Icon } from '@/components/ui/icon';
import { SIDEBAR_SORTS, type SidebarSort } from '../sidebar-sort';

const HOW_TO_ARRANGE = (
    <>
        <span className="pointer-coarse:hidden">Drag a row to move it, or a feed onto a category</span>
        <span className="pointer-fine:hidden">Press and hold a row to move it, or a feed onto a category</span>
    </>
);

export function SortMenu({ sort, onChange }: { sort: SidebarSort; onChange: (sort: SidebarSort) => void }) {
    const current = SIDEBAR_SORTS.flat().find((entry) => entry.sort === sort)?.label;
    const groups = SIDEBAR_SORTS.map((group) =>
        group.map((entry): RowAction => ({
            kind: 'item',
            key: entry.sort,
            label: entry.label,
            current: entry.sort === sort,
            hint: entry.sort === 'yours' ? HOW_TO_ARRANGE : undefined,
            onSelect: () => onChange(entry.sort),
        })));

    return (
        <RowActions
            label="Sort categories"
            showsLabel
            groups={groups}
            trigger={{
                content: (
                    <>
                        <Icon name="sort" size="inline" />
                        <span className="sr-only">Sort categories: </span>
                        {current}
                    </>
                ),
                className: '-mr-2 flex h-8 items-center gap-1.5 rounded-toggle px-2 whitespace-nowrap text-meta font-semibold text-ink-2 hover:bg-ink/6 hover:text-ink pointer-coarse:h-11',
            }}
        />
    );
}
