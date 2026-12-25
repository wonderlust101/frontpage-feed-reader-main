'use client';

// A category's "⋯", the same in the sidebar and Settings; each item shows only when its action is given. Rename and
// Delete hand over to the caller; guests can only recolour, so their "⋯" opens straight on the colour grid.

import type { Route } from 'next';
import { useId, useState } from 'react';
import { moveActions, RowActions, type RowAction } from '@/components/ui/row-actions';
import { markReadAction } from '@/components/app-shell/category-list/mark-read-action';
import { fieldOrNone, type FieldId } from '../fields';
import type { CategoryMove } from '../reader-categories';
import { FieldPicker } from './field-picker';

interface CategoryRowMenuProps {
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
    // The category page's Layout choices (Settings' rows).
    layout?: RowAction;
    onMarkAllRead?: () => void;
    // Its unread count, so Mark as read says how many ("Mark 6 as read").
    unread?: number | null;
    settingsHref?: Route;
    onDelete?: () => void;
}

const COLOR_PANEL = 'color';

export function CategoryRowMenu(props: CategoryRowMenuProps) {
    const { category, onRecolor, announce, place = 'sidebar', reorder, sortedBy, onTogglePin, onRename, layout, onMarkAllRead, unread, settingsHref, onDelete } = props;
    const id = useId();
    const [announcement, setAnnouncement] = useState('');

    const colorPanel = colorPanelAction({ name: category.name, fieldId: category.fieldId }, id, onRecolor, announce ?? setAnnouncement);

    const moves: RowAction[] = reorder
        ? moveActions(reorder, place === 'sidebar')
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
        layout ? [layout] : [],
        [
            ...(onMarkAllRead ? [markReadAction(onMarkAllRead, unread)] : []),
            ...(settingsHref ? [{ kind: 'link', key: 'settings', icon: 'manage', label: 'Manage in Settings', href: settingsHref } satisfies RowAction] : []),
        ],
        onDelete ? [{ kind: 'item', key: 'delete', icon: 'delete', label: 'Delete Category…', tone: 'danger', opensDialog: true, onSelect: onDelete }] : [],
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

export function pinAction(isPinned: boolean, onToggle: () => void): RowAction {
    return isPinned
        ? { kind: 'item', key: 'pin', icon: 'unpin', label: 'Unpin', onSelect: onToggle }
        : { kind: 'item', key: 'pin', icon: 'pin', label: 'Pin to Top', onSelect: onToggle };
}

// Change color ›, the colour grid in place: the menu's own and a list page's "⋯" draw the same panel. `id` names the
// grid's radio group; `announce` reads out the new colour.
export function colorPanelAction(
    category: { name: string; fieldId: FieldId },
    id: string,
    onRecolor: (fieldId: FieldId) => void,
    announce: (message: string) => void,
): RowAction {
    const dot = <span aria-hidden="true" className="field-dot fill-edge mx-0.5 size-3 flex-none rounded-full" style={{ background: fieldOrNone(category.fieldId).color }} />;

    return {
        kind: 'panel',
        key: COLOR_PANEL,
        icon: 'palette',
        label: 'Change Color',
        name: `Color for ${category.name}`,
        aside: dot,
        render: (close) => (
            <div>
                {/* The grid sets the panel's width, not the name: a long name wraps rather than widening the grid. */}
                {/* The current colour is the checked swatch below, so the heading doesn't name it again. */}
                {/* Shown for the full name (a sheet's title is cut to a line), but not read: the step is already named so. */}
                <p aria-hidden="true" className="px-2 pt-1.5 pb-2.5 text-ui leading-snug font-bold [overflow-wrap:anywhere] [contain:inline-size]">
                    Color for {category.name}
                </p>
                <FieldPicker
                    name={`${id}-field`}
                    legend={category.name}
                    value={category.fieldId}
                    onChange={(fieldId) => {
                        onRecolor(fieldId);
                        announce(fieldId === 'none' ? `${category.name} now has no color.` : `${category.name} now uses ${fieldOrNone(fieldId).name}.`);
                        close();
                    }}
                />
            </div>
        ),
    };
}
