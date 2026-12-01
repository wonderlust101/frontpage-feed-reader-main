'use client';

// ⇅ at the sidebar's Categories label: Your order, Most unread or A–Z, as a compact menu.

import { RowActions } from '@/components/app-shell/row-actions';
import { Icon } from '@/components/ui/icon';
import { SIDEBAR_SORTS, type SidebarSort } from '../sidebar-sort';

export function SortMenu({ sort, onChange }: { sort: SidebarSort; onChange: (sort: SidebarSort) => void }) {
    const current = SIDEBAR_SORTS.find((entry) => entry.sort === sort)?.label;

    return (
        <RowActions
            label="Sort categories"
            groups={[SIDEBAR_SORTS.map((entry) => ({ kind: 'item', key: entry.sort, label: entry.label, current: entry.sort === sort, onSelect: () => onChange(entry.sort) }))]}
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
