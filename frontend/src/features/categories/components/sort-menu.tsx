'use client';

// The sidebar's ⇅ sort menu, a tool icon with a chevron: the current order is in its name, its tooltip and the menu. Your
// order says how to set it (drag with a mouse, press and hold on touch), so the hint is there only when someone looks.

import { RowActions, type RowAction } from '@/components/ui/row-actions';
import { Icon } from '@/components/ui/icon';
import { SIDEBAR_SORTS, type SidebarSort } from '../sidebar-sort';

const HOW_TO_ARRANGE = (
    <>
        <span className="pointer-coarse:hidden">Drag a row to move it, or a feed onto a category</span>
        <span className="pointer-fine:hidden">Press and hold a row to move it, or a feed onto a category</span>
    </>
);

export function SortMenu({ sort, onChange }: { sort: SidebarSort; onChange: (sort: SidebarSort) => void }) {
    const name = `Sort: ${SIDEBAR_SORTS.flat().find((entry) => entry.sort === sort)?.label}`;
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
            triggerTitle={name}
            trigger={{
                content: (
                    <>
                        <Icon name="sort" size="inline" />
                        <Icon name="expand" size="inline" />
                        <span className="sr-only">{name}</span>
                    </>
                ),
                className: 'flex h-8 min-w-8 items-center justify-center gap-0.5 rounded-toggle px-1.5 text-ink-2 hover:bg-ink/8 hover:text-ink pointer-coarse:h-11',
            }}
        />
    );
}
