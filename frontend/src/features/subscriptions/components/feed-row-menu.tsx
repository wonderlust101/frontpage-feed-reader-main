'use client';

// A feed's "⋯": Pin to top, Rename, Move to category ›, Mark all as read and Open website, then Unsubscribe… apart. The
// same compact menu as a category's, so both read alike wherever they open. Move to category lists the reader's
// categories as plain data, Uncategorized included, with the feed's own marked.

import { RowActions, type RowAction } from '@/components/app-shell/row-actions';

// Where a feed can move: a category, or Uncategorized (`id` null). `color` is the dot's CSS color.
export type FeedDestination = { id: string | null; name: string; color: string };

type FeedRowMenuProps = {
    feed: { title: string; siteUrl: string | null; categoryId: string | null; isPinned: boolean };
    destinations: FeedDestination[];
    onTogglePin: () => void;
    onRename: () => void;
    onMove: (categoryId: string | null) => void;
    onMarkAllRead: () => void;
    onUnsubscribe: () => void;
};

export function FeedRowMenu({ feed, destinations, onTogglePin, onRename, onMove, onMarkAllRead, onUnsubscribe }: FeedRowMenuProps) {
    // The address comes from the feed; the API keeps only http(s), and this holds the line again where it becomes a link.
    const website = feed.siteUrl && /^https?:\/\//i.test(feed.siteUrl) ? feed.siteUrl : null;
    const moves: RowAction[] = destinations.map((destination) => ({
        kind: 'item',
        key: destination.id ?? 'uncategorized',
        label: destination.name,
        lead: <span aria-hidden="true" className="field-dot fill-edge mx-0.5 size-3 flex-none rounded-full" style={{ background: destination.color }} />,
        current: destination.id === feed.categoryId,
        onSelect: () => onMove(destination.id),
    }));

    const groups: RowAction[][] = [
        [
            feed.isPinned
                ? { kind: 'item', key: 'pin', icon: 'unpin', label: 'Unpin', onSelect: onTogglePin }
                : { kind: 'item', key: 'pin', icon: 'pin', label: 'Pin to top', onSelect: onTogglePin },
            { kind: 'item', key: 'rename', icon: 'edit', label: 'Rename', onSelect: onRename },
            { kind: 'submenu', key: 'move', icon: 'move-to', label: 'Move to category', items: moves },
            { kind: 'item', key: 'read', icon: 'mark-all-read', label: 'Mark all as read', onSelect: onMarkAllRead },
            ...(website ? [{ kind: 'link', key: 'site', icon: 'open-original', label: 'Open website', href: website, external: true } satisfies RowAction] : []),
        ],
        [{ kind: 'item', key: 'unsubscribe', icon: 'delete', label: 'Unsubscribe…', tone: 'danger', opensDialog: true, onSelect: onUnsubscribe }],
    ];

    return <RowActions label={`Actions for ${feed.title}`} groups={groups} />;
}
