// The "⋯" menus' Mark as read item, saying what it will do: "Mark 6 as read", or a dimmed "Nothing unread" at 0, so it
// isn't a blind press away from the item above it. Without a count (`unread` undefined) it reads "Mark all as read".

import { formatCount } from '@/components/app-shell/nav-entries';
import type { RowAction } from '@/components/app-shell/row-actions';

export function markReadAction(onSelect: () => void, unread?: number | null): RowAction {
    const label = unread === undefined || unread === null ? 'Mark all as read' : unread > 0 ? `Mark ${formatCount(unread)} as read` : 'Nothing unread';

    return { kind: 'item', key: 'read', icon: 'mark-all-read', label, disabled: unread === 0, onSelect };
}
