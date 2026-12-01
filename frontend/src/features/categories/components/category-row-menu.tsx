'use client';

// A category's "⋯", the same compact menu in the sidebar and in Settings: Reorder › and Pin, then Rename and Change color,
// then Mark all as read and Manage in Settings, then Delete category… apart. Each item shows only when its action is
// given. The menu acts and gets out of the way: Rename hands over to the caller's inline form, Delete to its
// confirmation, and Change color turns the menu into the colour grid, where a pick saves at once and closes it. Guests
// can only recolour, so their "⋯" opens straight on the grid.

import { useId, useState } from 'react';
import { RowActions, type RowAction } from '@/components/app-shell/row-actions';
import { fieldOrNone, type FieldId } from '../fields';
import type { CategoryMove } from '../reader-categories';
import { markReadAction } from '@/features/items/mark-read-action';
import { FieldPicker } from './field-picker';

type CategoryRowMenuProps = {
    category: { name: string; fieldId: FieldId; isPinned?: boolean };
    onRecolor: (fieldId: FieldId) => void;
    // Reads out a new colour from a region the caller already has (the shell's, Settings'); without it the menu draws its
    // own, so a long list doesn't carry one per row where it has a shared one.
    announce?: (message: string) => void;
    // "sidebar": the row is the tab stop, Shift+F10 opens "⋯" and F2 renames from it. "table": "⋯" is a tab stop of its own.
    place?: 'sidebar' | 'table';
    // Reorder ›, offered only while the list shows the reader's own order; `first` and `last` dim the moves that can't go.
    reorder?: { onMove: (move: CategoryMove) => void; first: boolean; last: boolean };
    // In place of `reorder` while another sort orders the list: why moving is off ("Sorted by Most unread"), and the way
    // back to Your order.
    sortedBy?: { label: string; onSwitch: () => void };
    onTogglePin?: () => void;
    onRename?: () => void;
    onMarkAllRead?: () => void;
    // Its unread count, so Mark as read says how many ("Mark 6 as read").
    unread?: number | null;
    settingsHref?: string;
    onDelete?: () => void;
};

const COLOR_PANEL = 'color';

export function CategoryRowMenu(props: CategoryRowMenuProps) {
    const { category, onRecolor, announce, place = 'sidebar', reorder, sortedBy, onTogglePin, onRename, onMarkAllRead, unread, settingsHref, onDelete } = props;
    const id = useId();
    const [announcement, setAnnouncement] = useState('');
    const field = fieldOrNone(category.fieldId);
    const dot = <span aria-hidden="true" className="field-dot fill-edge mx-0.5 size-3 flex-none rounded-full" style={{ background: field.color }} />;

    const colorPanel: RowAction = {
        kind: 'panel',
        key: COLOR_PANEL,
        icon: 'palette',
        label: 'Change color',
        aside: dot,
        render: (close) => (
            <div>
                {/* The grid sets the panel's width, not the name: a long name wraps rather than widening the grid. */}
                {/* The current colour is the checked swatch below, so the heading doesn't name it again. */}
                <p className="px-2 pt-1.5 pb-2.5 text-ui leading-snug font-bold [overflow-wrap:anywhere] [contain:inline-size]">Color for {category.name}</p>
                <FieldPicker
                    name={`${id}-field`}
                    legend={category.name}
                    value={category.fieldId}
                    onChange={(fieldId) => {
                        onRecolor(fieldId);
                        (announce ?? setAnnouncement)(fieldId === 'none' ? `${category.name} now has no color.` : `${category.name} now uses ${fieldOrNone(fieldId).name}.`);
                        close();
                    }}
                />
            </div>
        ),
    };

    const moves: RowAction[] = reorder
        ? [
                { kind: 'item', key: 'up', icon: 'move-up', label: 'Move up', shortcut: place === 'sidebar' ? 'Alt+ArrowUp' : undefined, disabled: reorder.first, onSelect: () => reorder.onMove('up') },
                { kind: 'item', key: 'down', icon: 'move-down', label: 'Move down', shortcut: place === 'sidebar' ? 'Alt+ArrowDown' : undefined, disabled: reorder.last, onSelect: () => reorder.onMove('down') },
                { kind: 'item', key: 'top', icon: 'move-top', label: 'Move to top', disabled: reorder.first, onSelect: () => reorder.onMove('top') },
                { kind: 'item', key: 'bottom', icon: 'move-bottom', label: 'Move to bottom', disabled: reorder.last, onSelect: () => reorder.onMove('bottom') },
            ]
        : sortedBy
            ? [
                    { kind: 'item', key: 'sorted', label: sortedBy.label, disabled: true, onSelect: () => {} },
                    { kind: 'item', key: 'switch', icon: 'sort', label: 'Switch to Your order', onSelect: sortedBy.onSwitch },
                ]
            : [];

    const groups: RowAction[][] = [
        [
            ...(moves.length > 0 ? [{ kind: 'submenu', key: 'reorder', icon: 'sort', label: 'Reorder', items: moves } satisfies RowAction] : []),
            ...(onTogglePin ? [pinAction(category.isPinned ?? false, onTogglePin)] : []),
        ],
        [
            ...(onRename ? [{ kind: 'item', key: 'rename', icon: 'edit', label: 'Rename', shortcut: place === 'sidebar' ? 'F2' : undefined, onSelect: onRename } satisfies RowAction] : []),
            colorPanel,
        ],
        [
            ...(onMarkAllRead ? [markReadAction(onMarkAllRead, unread)] : []),
            ...(settingsHref ? [{ kind: 'link', key: 'settings', icon: 'manage', label: 'Manage in Settings', href: settingsHref } satisfies RowAction] : []),
        ],
        onDelete ? [{ kind: 'item', key: 'delete', icon: 'delete', label: 'Delete category…', tone: 'danger', opensDialog: true, onSelect: onDelete }] : [],
    ];
    const hasMenu = groups.flat().length > 1;

    return (
        <>
            <RowActions
                label={hasMenu ? `Actions for ${category.name}` : `Color for ${category.name}`}
                groups={groups}
                triggerTabIndex={place === 'sidebar' ? -1 : undefined}
                triggerTitle={place === 'sidebar' ? `${hasMenu ? 'Actions' : 'Color'} (Shift+F10)` : undefined}
                startOn={hasMenu ? undefined : COLOR_PANEL}
            />
            {!announce && (
                <p role="status" className="sr-only">
                    {announcement}
                </p>
            )}
        </>
    );
}

function pinAction(isPinned: boolean, onToggle: () => void): RowAction {
    return isPinned
        ? { kind: 'item', key: 'pin', icon: 'unpin', label: 'Unpin', onSelect: onToggle }
        : { kind: 'item', key: 'pin', icon: 'pin', label: 'Pin to top', onSelect: onToggle };
}
