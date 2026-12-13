// What a screen reader hears during a drag.

import type { Announcements } from '@dnd-kit/core';
import { dataOf, isFeed, zoneOf, type RowData } from './collision';
import { ended } from './drag-session';

// dnd-kit draws instructions for its keyboard drag, which the rows don't use (their keys are Alt+↑/↓ and the menus, in
// the list's own description and each row's aria-keyshortcuts), so its text is left empty rather than unreferenced.
export const NO_INSTRUCTIONS = { draggable: '' };

const name = (source: { data: { current?: unknown } }) => dataOf(source)?.row.name ?? 'The row';

// A blocked drag holds still and says nothing; the sort menu says why.
export const ANNOUNCEMENTS: Announcements = {
    // A row from below Pinned opens a place to pin it there as it's picked up.
    onDragStart: ({ active }) => {
        const data = dataOf(active);

        if (data?.blocked)
            return undefined;

        return data?.group === 'pinned' ? `Picked up ${name(active)}.` : `Picked up ${name(active)}. A place to pin it opened in Pinned.`;
    },
    onDragOver: ({ active, over }) => {
        const target = over?.data.current as (RowData & { sortable?: { index: number; items: unknown[] } }) | undefined;
        const isPin = dataOf(active)?.group === 'pinned';

        // Over its own place, as it is the moment it's picked up: "Picked up …" stays.
        if (!target || over?.id === active.id)
            return undefined;

        if (zoneOf(over) === 'pin' || (!isPin && target.group === 'pinned'))
            return 'Over Pinned, to pin it.';

        if (zoneOf(over) === 'unpin')
            return 'Below Pinned, to unpin it.';

        if (target.accepts)
            return isFeed(dataOf(active)) ? `Over ${target.row.name}.` : undefined;

        return target.sortable ? `Place ${target.sortable.index + 1} of ${target.sortable.items.length}.` : undefined;
    },
    // A move is announced by the shell (a reorder's place, a filed feed's toast), so a drop only clears "Over …", which
    // would otherwise be left behind (an empty string clears it; nothing leaves it).
    onDragEnd: ({ active, over }) => (dataOf(active)?.blocked || (over && over.id !== active.id && !ended.isInPlace) ? '' : `${name(active)} stays where it was.`),
    onDragCancel: ({ active }) => (dataOf(active)?.blocked ? '' : `${name(active)} stays where it was.`),
};
