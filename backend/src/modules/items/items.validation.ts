// Every 400 is found before any 404, so a request with both kinds of problem always gets the 400. A feed or category id
// that isn't a UUID is "not found" (404), the same answer as for one the reader can't see.

import { ITEM_PAGE_SIZE, MAX_ITEM_PAGE_SIZE, UNCATEGORIZED } from '@frontpage/shared';
import { markAllReadBody } from '@frontpage/shared/requests';
import { z } from 'zod';
import { BadRequestError } from '../../errors';
import { parseInput, requireId } from '../../lib/validation';
import { decodeCursor } from './items.cursor';
import type { ItemListQuery, ItemScope, MarkAllReadCommand } from './items.types';

// Digits only, so "1.5", "1e2", "-1", " 5" and "" are refused.
const WHOLE_NUMBER = /^\d+$/;

// Unknown parameters (feed[], page, …) are dropped; one sent twice arrives as a list and is refused.
const listQuery = z
    .object({
        feed: z.string().optional(),
        category: z.string().optional(),
        unread: z.stringbool({ truthy: ['true'], falsy: ['false'], case: 'sensitive' }).default(false),
        order: z.enum(['newest', 'oldest']).default('newest'),
        limit: z.string().regex(WHOLE_NUMBER, 'must be a whole number').transform(Number).pipe(z.int().min(1).max(MAX_ITEM_PAGE_SIZE)).default(ITEM_PAGE_SIZE),
        cursor: z.string().optional(),
    })
    .refine((query) => query.feed === undefined || query.category === undefined, 'Filter by feed or by category, not both');

// Example: { category: 'uncategorized', unread: 'true' } → Uncategorized, unread only, newest first, 30 per page.
export function parseItemListQuery(query: unknown): ItemListQuery {
    const { feed, category, unread, order, limit, cursor } = parseInput(listQuery, query);
    const decoded = cursor === undefined ? null : decodeCursor(cursor);

    // A malformed cursor, or one made for the other order.
    if (cursor !== undefined && decoded?.order !== order)
        throw new BadRequestError('bad_request', 'cursor: not valid for this list; load the first page again');

    // Last, so that every 400 above wins over its 404s.
    return { scope: toScope(feed, category), unreadOnly: unread, order, limit, cursor: decoded };
}

// Same scopes as the list; `asOf` becomes a Date (null when the client sent none).
export function parseMarkAllRead(body: unknown): MarkAllReadCommand {
    const { feed, category, asOf } = parseInput(markAllReadBody, body);

    return { scope: toScope(feed, category), asOf: asOf === undefined ? null : new Date(asOf) };
}

// "uncategorized" means no category; throws `feed_not_found` / `category_not_found` (404) for a value that can't be an id.
function toScope(feed: string | undefined, category: string | undefined): ItemScope {
    if (feed !== undefined)
        return { kind: 'feed', feedId: requireId(feed, 'feed_not_found', 'Feed not found') };

    if (category === undefined)
        return { kind: 'all' };

    if (category === UNCATEGORIZED)
        return { kind: 'category', categoryId: null };

    return { kind: 'category', categoryId: requireId(category, 'category_not_found', 'Category not found') };
}
