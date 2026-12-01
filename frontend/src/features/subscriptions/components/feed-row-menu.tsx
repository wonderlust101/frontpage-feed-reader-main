'use client';

// A feed's "⋯", grouped as a category's is: Reorder › (a pinned row in the sidebar) and Pin to top, then Rename and Move
// to category ›, then Mark all as read, Manage in Settings and Open website, then Unsubscribe… apart. The same compact
// menu as a category's, so both read alike wherever they open; items show when their action is given. Move to category lists the reader's categories as plain
// data, Uncategorized included, with the feed's own marked.

import { RowActions, type RowAction } from '@/components/app-shell/row-actions';
import { markReadAction } from '@/features/items/mark-read-action';

// Where a feed can move: a category, or Uncategorized (`id` null). `color` is the dot's CSS color; `startsGroup` puts a
// rule before it in Move to category › (the sidebar's groups).
export type FeedDestination = { id: string | null; name: string; color: string; startsGroup?: boolean };

// Where Reorder › can move a row; `first` and `last` dim the moves that can't go.
type RowMoves = { onMove: (move: 'up' | 'down' | 'top' | 'bottom') => void; first: boolean; last: boolean };

type FeedRowMenuProps = {
    feed: { title: string; siteUrl: string | null; categoryId: string | null; isPinned: boolean };
    destinations: FeedDestination[];
    // "sidebar": the row is the tab stop and Shift+F10 opens "⋯"; "table": "⋯" is a tab stop of its own.
    place?: 'sidebar' | 'table';
    reorder?: RowMoves;
    onTogglePin: () => void;
    onRename?: () => void;
    settingsHref?: string;
    onMove: (categoryId: string | null) => void;
    onMarkAllRead: () => void;
    // Its unread count, so Mark as read says how many ("Mark 3 as read").
    unread?: number | null;
    onUnsubscribe: () => void;
};

export function FeedRowMenu({ feed, destinations, place = 'table', reorder, onTogglePin, onRename, settingsHref, onMove, onMarkAllRead, unread, onUnsubscribe }: FeedRowMenuProps) {
    // The address comes from the feed; the API keeps only http(s), and this holds the line again where it becomes a link.
    const website = feed.siteUrl && /^https?:\/\//i.test(feed.siteUrl) ? feed.siteUrl : null;
    const moves: RowAction[] = destinations.flatMap((destination) => {
        const key = destination.id ?? 'uncategorized';
        const move: RowAction = {
            kind: 'item',
            key,
            label: destination.name,
            lead: <span aria-hidden="true" className="field-dot fill-edge mx-0.5 size-3 flex-none rounded-full" style={{ background: destination.color }} />,
            current: destination.id === feed.categoryId,
            onSelect: () => onMove(destination.id),
        };

        return destination.startsGroup ? [{ kind: 'separator', key: `before-${key}` }, move] : [move];
    });

    const rowMoves: RowAction[] = reorder
        ? [
                { kind: 'item', key: 'up', icon: 'move-up', label: 'Move up', shortcut: place === 'sidebar' ? 'Alt+ArrowUp' : undefined, disabled: reorder.first, onSelect: () => reorder.onMove('up') },
                { kind: 'item', key: 'down', icon: 'move-down', label: 'Move down', shortcut: place === 'sidebar' ? 'Alt+ArrowDown' : undefined, disabled: reorder.last, onSelect: () => reorder.onMove('down') },
                { kind: 'item', key: 'top', icon: 'move-top', label: 'Move to top', disabled: reorder.first, onSelect: () => reorder.onMove('top') },
                { kind: 'item', key: 'bottom', icon: 'move-bottom', label: 'Move to bottom', disabled: reorder.last, onSelect: () => reorder.onMove('bottom') },
            ]
        : [];

    const groups: RowAction[][] = [
        [
            ...(reorder ? [{ kind: 'submenu', key: 'reorder', icon: 'sort', label: 'Reorder', items: rowMoves } satisfies RowAction] : []),
            feed.isPinned
                ? { kind: 'item', key: 'pin', icon: 'unpin', label: 'Unpin', onSelect: onTogglePin }
                : { kind: 'item', key: 'pin', icon: 'pin', label: 'Pin to top', onSelect: onTogglePin },
        ],
        [
            ...(onRename ? [{ kind: 'item', key: 'rename', icon: 'edit', label: 'Rename', shortcut: place === 'sidebar' ? 'F2' : undefined, onSelect: onRename } satisfies RowAction] : []),
            { kind: 'submenu', key: 'move', icon: 'move-to', label: 'Move to category', items: moves },
        ],
        [
            markReadAction(onMarkAllRead, unread),
            ...(settingsHref ? [{ kind: 'link', key: 'settings', icon: 'manage', label: 'Manage in Settings', href: settingsHref } satisfies RowAction] : []),
            ...(website ? [{ kind: 'link', key: 'site', icon: 'open-original', label: 'Open website', href: website, external: true } satisfies RowAction] : []),
        ],
        [{ kind: 'item', key: 'unsubscribe', icon: 'delete', label: 'Unsubscribe…', tone: 'danger', opensDialog: true, onSelect: onUnsubscribe }],
    ];

    return (
        <RowActions
            label={`Actions for ${feed.title}`}
            groups={groups}
            triggerTabIndex={place === 'sidebar' ? -1 : undefined}
            triggerTitle={place === 'sidebar' ? 'Actions (Shift+F10)' : undefined}
        />
    );
}
