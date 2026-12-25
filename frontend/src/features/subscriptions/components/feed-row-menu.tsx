'use client';

// A feed's "⋯", grouped like a category's so both read alike; items show when their action is given. Move to category
// lists the reader's categories as plain data, Uncategorized included, with the feed's own marked.

import type { Route } from 'next';
import { moveActions, RowActions, type RowAction, type RowMoves } from '@/components/ui/row-actions';
import { markReadAction } from '@/components/app-shell/category-list/mark-read-action';
import { isWebUrl } from '@/lib/web-url';
import type { FeedDestination } from '../reader-subscriptions';

interface FeedRowMenuProps {
    feed: { title: string; siteUrl: string | null; categoryId: string | null; isPinned: boolean };
    destinations: FeedDestination[];
    // "sidebar": the row is the tab stop and Shift+F10 opens "⋯"; "table": "⋯" is a tab stop of its own.
    place?: 'sidebar' | 'table';
    reorder?: RowMoves;
    // A broken feed's own fixes (Check Again, Find New Address…), first in the menu.
    fixes?: RowAction[];
    onTogglePin: () => void;
    onRename?: () => void;
    // The feed page's Layout choices (Settings' rows).
    layout?: RowAction;
    settingsHref?: Route;
    onMove: (categoryId: string | null) => void;
    // Move to › New category…, which makes the category the feed goes into (Settings' rows).
    onMoveToNew?: () => void;
    onMarkAllRead: () => void;
    // Its unread count, so Mark as read says how many ("Mark 3 as read").
    unread?: number | null;
    onUnsubscribe: () => void;
}

export function FeedRowMenu(props: FeedRowMenuProps) {
    const { feed, destinations, place = 'table', reorder, fixes = [], onTogglePin, onRename, layout, settingsHref, onMove, onMoveToNew, onMarkAllRead, unread, onUnsubscribe } = props;
    // The address comes from the feed; the API keeps only http(s), and this holds the line again where it becomes a link.
    const website = isWebUrl(feed.siteUrl) ? feed.siteUrl : null;
    const moves = moveToCategoryAction(destinations, feed.categoryId, onMove, onMoveToNew);

    const rowMoves: RowAction[] = reorder ? moveActions(reorder, place === 'sidebar') : [];

    const groups: RowAction[][] = [
        fixes,
        [
            ...(reorder ? [{ kind: 'submenu', key: 'reorder', icon: 'sort', label: 'Reorder', items: rowMoves } satisfies RowAction] : []),
            feed.isPinned
                ? { kind: 'item', key: 'pin', icon: 'unpin', label: 'Unpin', onSelect: onTogglePin }
                : { kind: 'item', key: 'pin', icon: 'pin', label: 'Pin to Top', onSelect: onTogglePin },
        ],
        [
            ...(onRename ? [{ kind: 'item', key: 'rename', icon: 'edit', label: 'Rename', shortcut: place === 'sidebar' ? 'F2' : undefined, onSelect: onRename } satisfies RowAction] : []),
            moves,
        ],
        layout ? [layout] : [],
        [
            markReadAction(onMarkAllRead, unread),
            ...(settingsHref ? [{ kind: 'link', key: 'settings', icon: 'manage', label: 'Manage in Settings', href: settingsHref } satisfies RowAction] : []),
            ...(website ? [{ kind: 'link', key: 'site', icon: 'open-original', label: 'Open Website', href: website, external: true } satisfies RowAction] : []),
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

// Move to category ›: the reader's categories as plain data, the feed's own marked, then New category… where given. A
// list page's "⋯" offers it too.
export function moveToCategoryAction(
    destinations: FeedDestination[],
    categoryId: string | null,
    onMove: (categoryId: string | null) => void,
    onNew?: () => void,
): RowAction {
    const items = destinations.flatMap((destination): RowAction[] => {
        const key = destination.id ?? 'uncategorized';
        const move: RowAction = {
            kind: 'item',
            key,
            label: destination.name,
            lead: <span aria-hidden="true" className="field-dot fill-edge mx-0.5 size-3 flex-none rounded-full" style={{ background: destination.color }} />,
            current: destination.id === categoryId,
            onSelect: () => onMove(destination.id),
        };

        return destination.startsGroup ? [{ kind: 'separator', key: `before-${key}` }, move] : [move];
    });

    const create: RowAction[] = onNew ? [{ kind: 'separator', key: 'before-new' }, { kind: 'item', key: 'new', icon: 'add-feed', label: 'New Category…', onSelect: onNew }] : [];

    return { kind: 'submenu', key: 'move', icon: 'move-to', label: 'Move to Category', items: [...items, ...create] };
}
