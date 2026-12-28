'use client';

// One row shape for All, Categories and Feeds (the look is `.lib-row` in components.css): the box in select mode, the
// icon tile, the name over its quiet line, the unread count, the layout and ⋯.

import type { ReactNode } from 'react';
import { FeedTile } from '@/components/ui/feed-tile';
import { Icon } from '@/components/ui/icon';
import { SelectCheckbox } from '@/components/ui/select-checkbox';
import { LAYOUT_ICONS, layoutName } from '@/features/items/page-layouts';
import type { ResolvedLayout } from '../../../_lib/resolve-layout';
import { useSettingsActions } from '../_lib/settings-store';
import { useRowTap } from '../_hooks/use-row-tap';
import { ROW_HOVER, SELECTED_ROW } from './row-kit';

interface LibraryRowProps {
    rowKey: string;
    // The box's name: "Select <name>".
    name: string;
    isSelected: boolean;
    // A link with ?feed= opened on this row: tinted until focus leaves it.
    isArrived?: boolean;
    lead: ReactNode;
    children: ReactNode;
    unread: number;
    layout: ResolvedLayout;
    menu: ReactNode;
}

interface IconTileProps {
    iconUrl: string | null;
    initial: string;
    // The letter's fill when there is no icon: the category's colour.
    color: string;
}

export function LibraryRow({ rowKey, name, isSelected, isArrived = false, lead, children, unread, layout, menu }: LibraryRowProps) {
    const onTap = useRowTap()(rowKey);
    const { toggle, setArrived } = useSettingsActions();
    const isFeed = rowKey.startsWith('feed:');

    return (
        <li
            data-row-key={rowKey}
            data-arrived={isArrived || undefined}
            onClick={onTap}
            onBlur={(event) => {
                // Focus leaving the row, or the window (no relatedTarget), ends the arrival.
                if (isArrived && !event.currentTarget.contains(event.relatedTarget))
                    setArrived(null);
            }}
            className={`lib-row ${isSelected || isArrived ? SELECTED_ROW : ROW_HOVER} ${onTap ? 'cursor-pointer' : ''}`}
        >
            <span className="lib-lead">
                <span data-tour={isFeed ? 'feed-checkbox' : undefined} className="lib-box">
                    <SelectCheckbox label={`Select ${name}`} checked={isSelected} onChange={() => toggle(rowKey)} />
                </span>
                {lead}
            </span>
            <span className="lib-text">{children}</span>
            <UnreadCount count={unread} />
            <RowLayout layout={layout} />
            <span className="lib-menu">{menu}</span>
        </li>
    );
}

// A feed's icon on a paper tile, or its letter on its category's colour.
export function IconTile({ iconUrl, initial, color }: IconTileProps) {
    return (
        <span aria-hidden="true" className="lib-tile">
            <FeedTile initial={initial} color={color} size="md" iconUrl={iconUrl} loading="lazy" />
        </span>
    );
}

// The number, with "unread" for screen readers (and on phones, where there is room to say it) and in its title. A
// no-break space, as the pill's flex layout drops a plain one.
export function UnreadCount({ count }: { count: number }) {
    return (
        <span className="lib-unread" title={`${count.toLocaleString('en')} unread`}>
            {count.toLocaleString('en')}
            <span className="lib-unread-word">{'\u00a0'}unread</span>
        </span>
    );
}

// The layout the page shows: in ink when it is the row's own, muted with "from <parent>" when it follows its parent.
export function RowLayout({ layout }: { layout: ResolvedLayout }) {
    const name = layoutName(layout.layout);
    const parent = layout.own === null ? layout.parent : null;

    return (
        <span className="lib-layout" data-own={parent ? undefined : ''} title={parent ? `${name}, from ${parent.name}` : `${name} layout`}>
            <Icon name={LAYOUT_ICONS[layout.layout]} size="inline" />
            <span className="lib-layout-name">{name}</span>
            <span className="sr-only">{parent ? ` layout, from ${parent.name}` : ' layout'}</span>
        </span>
    );
}
