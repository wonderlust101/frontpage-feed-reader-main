import type { ItemOrder } from '@frontpage/shared';
import type { ItemCursor } from '../items/items.types';

/** What a guest list covers: everything in the catalogue, one catalogue feed, or one catalogue category (by slug). */
export type GuestScope = { kind: 'all' } | { kind: 'feed'; feedId: string } | { kind: 'category'; categoryId: string };

export interface GuestListQuery {
    scope: GuestScope;
    order: ItemOrder;
    limit: number;
    cursor: ItemCursor | null;
}
