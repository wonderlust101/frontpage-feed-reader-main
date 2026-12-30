import type { ItemOrder } from '@frontpage/shared';

/** What a list or mark-all covers: everything, one feed, or one category (`categoryId: null` = Uncategorized). */
export type ItemScope = { kind: 'all' } | { kind: 'feed'; feedId: string } | { kind: 'category'; categoryId: string | null };

/** An item as an address names it: by id, or by its short id (/feed/the-verge/x7Kp2mQa). */
export type ItemRef = { id: string } | { shortId: string };

export interface ItemCursor {
    order: ItemOrder;
    /** Postgres text with microseconds, never a JS Date, which would round it. */
    sortAt: string;
    id: string;
}

export interface ItemListQuery {
    scope: ItemScope;
    unreadOnly: boolean;
    order: ItemOrder;
    limit: number;
    cursor: ItemCursor | null;
    /** Only items first seen after this, whatever their date; every item when left out. */
    since?: Date | undefined;
}

export interface MarkAllReadCommand {
    scope: ItemScope;
    /** null when the client sent none: the service uses the current time. */
    asOf: Date | null;
}
