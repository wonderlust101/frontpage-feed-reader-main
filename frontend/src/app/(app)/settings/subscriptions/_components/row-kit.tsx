// The pieces every Subscriptions view draws its rows from: what a row needs from the manager, the row tints and the pin.

import type { Subscription } from '@frontpage/shared';
import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import type { ReaderCategory } from '@/features/categories/reader-categories';
import type { ItemScope } from '@/features/items/items-query';
import type { FeedDestination } from '@/features/subscriptions/reader-subscriptions';
import type { ResolvedLayout } from '../../../_lib/resolve-layout';

// What a view needs from the manager to draw a row: the menus, the rename form, the colours, unread counts and layouts.
export interface RowKit {
    // The rename form in the row's name cell, or null while it isn't being renamed.
    renameForm: (key: string) => ReactNode;
    // The row's ⋯, with the layout the row shows for its Layout choices; null is Uncategorized's.
    categoryMenu: (category: ReaderCategory | null, layout: ResolvedLayout) => ReactNode;
    feedMenu: (feed: Subscription, layout: ResolvedLayout) => ReactNode;
    // A category's colour and name; null is Uncategorized.
    fieldColor: (categoryId: string | null) => string;
    categoryName: (categoryId: string | null) => string;
    // A feed's unread count, by its feed id.
    unreadOf: (feedId: string) => number;
    layoutOf: (scope: ItemScope) => ResolvedLayout;
    // Where a feed can move, for the rows to compare (their ⋯ reads them).
    destinations: FeedDestination[];
}

// A selected row keeps its tint under the pointer; any other row takes ground 2 on hover.
export const SELECTED_ROW = 'bg-row-picked row-picked';

export const ROW_HOVER = 'hover:bg-ground-2';

// Inline after the name's last word, so a wrapped name keeps it beside the text.
export function PinMark() {
    return <Icon name="pin" size="inline" label="Pinned" className="ml-1.5 inline-block -translate-y-px align-middle text-ink-2" />;
}
