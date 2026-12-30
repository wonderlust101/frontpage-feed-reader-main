import { ITEM_PAGE_SIZE, MAX_ITEM_PAGE_SIZE, SHORT_ID_PATTERN, UNCATEGORIZED, type ItemOrder } from '@frontpage/shared';
import { markAllReadBody, utcTimestamp } from '@frontpage/shared/requests';
import { z } from 'zod';
import { BadRequestError } from '../../errors';
import { parseInput, requireId } from '../../lib/validation';
import { decodeCursor } from './items.cursor';
import type { ItemCursor, ItemListQuery, ItemRef, ItemScope, MarkAllReadCommand } from './items.types';

// Digits only, so "1.5", "1e2", "-1", " 5" and "" are refused.
const WHOLE_NUMBER = /^\d+$/;

// The parameters a guest's lists take too (guest.validation.ts): which list, and which page of it.
export const SCOPE_SHAPE = { feed: z.string().optional(), category: z.string().optional() };
export const PAGE_SHAPE = {
    order: z.enum(['newest', 'oldest']).default('newest'),
    limit: z.string().regex(WHOLE_NUMBER, 'must be a whole number').transform(Number).pipe(z.int().min(1).max(MAX_ITEM_PAGE_SIZE)).default(ITEM_PAGE_SIZE),
    cursor: z.string().optional(),
};

// The rule on the two of them, and what a request that breaks it is told.
export const ONE_SCOPE = [
    (query: { feed?: string; category?: string }) => query.feed === undefined || query.category === undefined,
    'Filter by feed or by category, not both',
] as const;

// Unknown parameters (feed[], page, …) are dropped; one sent twice arrives as a list and is refused.
const itemScopeQuery = z.object(SCOPE_SHAPE).refine(...ONE_SCOPE);

const listQuery = z
    .object({
        ...SCOPE_SHAPE,
        unread: z.stringbool({ truthy: ['true'], falsy: ['false'], case: 'sensitive' }).default(false),
        ...PAGE_SHAPE,
        since: utcTimestamp.transform((value) => new Date(value)).optional(),
    })
    .refine(...ONE_SCOPE);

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
    const { feed, category, unread, order, limit, cursor, since } = parseInput(listQuery, query);
    const decoded = parseCursor(cursor, order);

    // Last, so that every 400 above wins over its 404s.
    return { scope: toScope(feed, category), unreadOnly: unread, order, limit, cursor: decoded, since };
}

/**
 * Reads a list's `cursor` parameter. Guest lists use it too.
 *
 * @param cursor - The parameter, if any.
 * @param order - The list's order.
 * @returns The cursor, or null for the first page.
 * @throws {BadRequestError} `bad_request` (400) for a malformed cursor, or one made for the other order.
 */
export function parseCursor(cursor: string | undefined, order: ItemOrder): ItemCursor | null {
    if (cursor === undefined)
        return null;

    const decoded = decodeCursor(cursor);

    if (decoded?.order !== order)
        throw new BadRequestError('bad_request', 'cursor: not valid for this list; load the first page again');

    return decoded;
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
