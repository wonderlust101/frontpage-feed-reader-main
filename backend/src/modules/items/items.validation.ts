import { ITEM_PAGE_SIZE, MAX_ITEM_PAGE_SIZE, UNCATEGORIZED } from '@frontpage/shared';
import { markAllReadBody } from '@frontpage/shared/requests';
import { z } from 'zod';
import { BadRequestError } from '../../errors';
import { SHORT_ID_PATTERN } from '../../lib/short-id';
import { parseInput, requireId } from '../../lib/validation';
import { decodeCursor } from './items.cursor';
import type { ItemListQuery, ItemRef, ItemScope, MarkAllReadCommand } from './items.types';

// Digits only, so "1.5", "1e2", "-1", " 5" and "" are refused.
const WHOLE_NUMBER = /^\d+$/;

const FEED_OR_CATEGORY = 'Filter by feed or by category, not both';

// Unknown parameters (feed[], page, …) are dropped; one sent twice arrives as a list and is refused.
const itemScopeQuery = z
    .object({ feed: z.string().optional(), category: z.string().optional() })
    .refine((query) => query.feed === undefined || query.category === undefined, FEED_OR_CATEGORY);

const listQuery = z
    .object({
        feed: z.string().optional(),
        category: z.string().optional(),
        unread: z.stringbool({ truthy: ['true'], falsy: ['false'], case: 'sensitive' }).default(false),
        order: z.enum(['newest', 'oldest']).default('newest'),
        limit: z.string().regex(WHOLE_NUMBER, 'must be a whole number').transform(Number).pipe(z.int().min(1).max(MAX_ITEM_PAGE_SIZE)).default(ITEM_PAGE_SIZE),
        cursor: z.string().optional(),
    })
    .refine((query) => query.feed === undefined || query.category === undefined, FEED_OR_CATEGORY);

/**
 * Checks GET /api/items's query. Every 400 is found before any 404, so a request with both kinds of problem gets the
 * 400.
 *
 * @param query - `req.query`, unchecked.
 * @returns The list query, with defaults: everything, unread and read, newest first, 30 per page, first page.
 * @throws {BadRequestError} `bad_request` (400) for a bad parameter or a cursor that isn't valid for this list.
 * @throws {NotFoundError} `feed_not_found` / `category_not_found` (404) for an id that isn't a UUID.
 * @example
 * parseItemListQuery({ category: 'uncategorized', unread: 'true' }) // → Uncategorized, unread only, newest first, 30
 */
export function parseItemListQuery(query: unknown): ItemListQuery {
    const { feed, category, unread, order, limit, cursor } = parseInput(listQuery, query);
    const decoded = cursor === undefined ? null : decodeCursor(cursor);

    // A malformed cursor, or one made for the other order.
    if (cursor !== undefined && decoded?.order !== order)
        throw new BadRequestError('bad_request', 'cursor: not valid for this list; load the first page again');

    // Last, so that every 400 above wins over its 404s.
    return { scope: toScope(feed, category), unreadOnly: unread, order, limit, cursor: decoded };
}

/**
 * Checks the list parameters of GET /api/items/:id: which list the reader came from.
 *
 * @param query - `req.query`, unchecked.
 * @returns The scope: one feed, one category, Uncategorized, or everything when none is given.
 * @throws {BadRequestError} `bad_request` (400) for a bad parameter, or both `feed` and `category`.
 * @throws {NotFoundError} `feed_not_found` / `category_not_found` (404) for an id that isn't a UUID.
 */
export function parseItemScopeQuery(query: unknown): ItemScope {
    const { feed, category } = parseInput(itemScopeQuery, query);

    return toScope(feed, category);
}

/**
 * Checks a mark-all body, with the same scopes as the list.
 *
 * @param body - `req.body`, unchecked.
 * @returns The scope, and `asOf` as a Date (null when the client sent none).
 * @throws {BadRequestError} `bad_request` (400) for a bad body.
 * @throws {NotFoundError} `feed_not_found` / `category_not_found` (404) for an id that isn't a UUID.
 */
export function parseMarkAllRead(body: unknown): MarkAllReadCommand {
    const { feed, category, asOf } = parseInput(markAllReadBody, body);

    return { scope: toScope(feed, category), asOf: asOf === undefined ? null : new Date(asOf) };
}

/**
 * The scope a request names.
 *
 * @param feed - The `feed` parameter, if any.
 * @param category - The `category` parameter, if any; "uncategorized" means no category.
 * @returns One feed, one category, Uncategorized, or everything.
 * @throws {NotFoundError} `feed_not_found` / `category_not_found` (404) for a value that can't be an id: the same
 * answer as for one the reader can't see.
 */
function toScope(feed: string | undefined, category: string | undefined): ItemScope {
    if (feed !== undefined)
        return { kind: 'feed', feedId: requireId(feed, 'feed_not_found', 'Feed not found') };

    if (category === undefined)
        return { kind: 'all' };

    if (category === UNCATEGORIZED)
        return { kind: 'category', categoryId: null };

    return { kind: 'category', categoryId: requireId(category, 'category_not_found', 'Category not found') };
}

/**
 * Reads an item from an address part: its id, or its short id. Guest reads use it too.
 *
 * @param value - The id or short id as the URL has it.
 * @returns The reference to look up.
 * @throws {NotFoundError} `item_not_found` (404) when it's neither: the same answer as an item the reader can't see.
 */
export function parseItemRef(value: string): ItemRef {
    return SHORT_ID_PATTERN.test(value) ? { shortId: value } : { id: requireId(value, 'item_not_found', 'Item not found') };
}
