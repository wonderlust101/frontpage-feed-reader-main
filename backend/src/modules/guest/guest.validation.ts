import { ITEM_PAGE_SIZE, MAX_ITEM_PAGE_SIZE } from '@frontpage/shared';
import { CATALOGUE } from '@frontpage/shared/catalogue';
import { z } from 'zod';
import { BadRequestError, NotFoundError } from '../../errors';
import { parseInput, requireId } from '../../lib/validation';
import { decodeCursor } from '../items/items.cursor';
import type { GuestListQuery } from './guest.types';

// Digits only, so "1.5", "1e2", "-1", " 5" and "" are refused.
const WHOLE_NUMBER = /^\d+$/;

// Unknown parameters are dropped; one sent twice arrives as a list and is refused.
const listQuery = z
    .object({
        feed: z.string().optional(),
        category: z.string().optional(),
        order: z.enum(['newest', 'oldest']).default('newest'),
        limit: z.string().regex(WHOLE_NUMBER, 'must be a whole number').transform(Number).pipe(z.int().min(1).max(MAX_ITEM_PAGE_SIZE)).default(ITEM_PAGE_SIZE),
        cursor: z.string().optional(),
    })
    .refine((query) => query.feed === undefined || query.category === undefined, 'Filter by feed or by category, not both');

const CATEGORY_IDS = new Set(CATALOGUE.map((category) => category.id));

/**
 * Checks GET /api/guest/items's query. Every 400 is found before any 404, so a request with both kinds of problem gets
 * the 400.
 *
 * @param query - `req.query`, unchecked.
 * @returns The list query, with defaults: the whole catalogue, newest first, 30 per page, first page.
 * @throws {BadRequestError} `bad_request` (400) for a bad parameter or a cursor that isn't valid for this list.
 * @throws {NotFoundError} `feed_not_found` (an id that isn't a UUID) or `category_not_found` (a slug that isn't
 * in the catalogue) (404).
 */
export function parseGuestListQuery(query: unknown): GuestListQuery {
    const { feed, category, order, limit, cursor } = parseInput(listQuery, query);
    const decoded = cursor === undefined ? null : decodeCursor(cursor);

    if (cursor !== undefined && decoded?.order !== order)
        throw new BadRequestError('bad_request', 'cursor: not valid for this list; load the first page again');

    // Last, so that every 400 above wins over its 404s. Whether a feed id is in the catalogue is the service's check.
    if (feed !== undefined)
        return { scope: { kind: 'feed', feedId: requireId(feed, 'feed_not_found', 'Feed not found') }, order, limit, cursor: decoded };

    if (category !== undefined) {
        if (!CATEGORY_IDS.has(category))
            throw new NotFoundError('category_not_found', 'Category not found');

        return { scope: { kind: 'category', categoryId: category }, order, limit, cursor: decoded };
    }

    return { scope: { kind: 'all' }, order, limit, cursor: decoded };
}
