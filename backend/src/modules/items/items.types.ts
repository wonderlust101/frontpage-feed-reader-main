// Backend-only: what a checked GET /api/items request means. A scope is everything, one feed, or one category
// (`categoryId: null` = Uncategorized); a cursor's `sortAt` is Postgres text with microseconds, never a JS Date.

import type { ItemOrder } from '@frontpage/shared';

export type ItemScope = { kind: 'all' } | { kind: 'feed'; feedId: string } | { kind: 'category'; categoryId: string | null };

export interface ItemCursor {
    order: ItemOrder;
    sortAt: string;
    id: string;
}

export interface ItemListQuery {
    scope: ItemScope;
    unreadOnly: boolean;
    order: ItemOrder;
    limit: number;
    cursor: ItemCursor | null;
}

// A checked "mark all as read": `asOf` is null when the client sent none (the service uses the current time).
export interface MarkAllReadCommand {
    scope: ItemScope;
    asOf: Date | null;
}
