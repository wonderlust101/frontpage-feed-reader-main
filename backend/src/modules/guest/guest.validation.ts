import { GUEST_WINDOW_DAYS } from '@frontpage/shared';
import { CATALOGUE } from '@frontpage/shared/catalogue';
import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { env } from '../../config/env';
import { NotFoundError } from '../../errors';
import { parseInput, requireId } from '../../lib/validation';
import { ONE_SCOPE, PAGE_SHAPE, parseCursor, SCOPE_SHAPE } from '../items/items.validation';
import type { GuestListQuery, GuestScope } from './guest.types';

// As the reader's lists (items.validation.ts), without `unread`: a guest's reads are on the device.
const listQuery = z.object({ ...SCOPE_SHAPE, ...PAGE_SHAPE }).refine(...ONE_SCOPE);

const scopeQuery = z.object(SCOPE_SHAPE).refine(...ONE_SCOPE);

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
    const decoded = parseCursor(cursor, order);

    // Last, so that every 400 above wins over its 404s.
    return { scope: toScope(feed, category), order, limit, cursor: decoded };
}

/**
 * Checks GET /api/guest/items/:id's query: the list the reader came from.
 *
 * @param query - `req.query`, unchecked.
 * @returns The scope; the whole catalogue when none is named.
 * @throws {BadRequestError} `bad_request` (400) for a bad parameter, or both `feed` and `category`.
 * @throws {NotFoundError} `feed_not_found` / `category_not_found` (404), as for the list.
 */
export function parseGuestScopeQuery(query: unknown): GuestScope {
    const { feed, category } = parseInput(scopeQuery, query);

    return toScope(feed, category);
}

/**
 * The scope a request names. Whether a feed id is in the catalogue is the service's check.
 *
 * @param feed - The `feed` parameter, if any.
 * @param category - The `category` parameter, if any.
 * @returns One feed, one category, or the whole catalogue.
 * @throws {NotFoundError} `feed_not_found` (an id that isn't a UUID) or `category_not_found` (404).
 */
function toScope(feed: string | undefined, category: string | undefined): GuestScope {
    if (feed !== undefined)
        return { kind: 'feed', feedId: requireId(feed, 'feed_not_found', 'Feed not found') };

    if (category === undefined)
        return { kind: 'all' };

    if (!CATEGORY_IDS.has(category))
        throw new NotFoundError('category_not_found', 'Category not found');

    return { kind: 'category', categoryId: category };
}

const countsQuery = z.object({ since: z.iso.datetime({ offset: true }) });
const MINUTE_MS = 60 * 1000;

/**
 * Checks GET /api/guest/items/counts's query: `since`, when the visitor last looked. Floored to the minute and clamped
 * between the window start and now, so equal minutes give equal answers and nothing older than the window is counted.
 *
 * @remarks Shared caches key on the raw URL, so the client (FRR-35) must floor `since` to the minute itself for answers
 * to cache well.
 * @param query - `req.query`, unchecked.
 * @param now - The time the window starts from.
 * @returns The effective `since`.
 * @throws {BadRequestError} `bad_request` (400) when `since` is missing or isn't an ISO 8601 date and time.
 */
export function parseGuestCountsQuery(query: unknown, now = new Date()): Date {
    const { since } = parseInput(countsQuery, query);
    const floorToMinute = (ms: number) => Math.floor(ms / MINUTE_MS) * MINUTE_MS;
    const windowStart = floorToMinute(now.getTime() - GUEST_WINDOW_DAYS * 24 * 60 * MINUTE_MS);

    return new Date(Math.min(Math.max(floorToMinute(new Date(since).getTime()), windowStart), floorToMinute(now.getTime())));
}

/**
 * Whether a request's `X-Guest-Server-Key` is the site's own server key, which lifts the guest API's per-IP limit.
 *
 * @remarks The site's server reads for every guest from one address. Compared as SHA-256 digests in constant time, so
 * neither the key nor its length leaks; unset here (`GUEST_SERVER_KEY`) means no request matches.
 * @param sent - The header's value, if any.
 * @returns True only when both are set and equal.
 */
export function isGuestServerKey(sent: string | undefined): boolean {
    const key = env.GUEST_SERVER_KEY;

    if (!key || !sent)
        return false;

    return timingSafeEqual(createHash('sha256').update(sent).digest(), createHash('sha256').update(key).digest());
}
