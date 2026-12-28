import type { DiscoverResponse, GuestFeedListResponse, ItemCountsResponse, ItemListResponse, ItemResponse } from '@frontpage/shared';
import type { Database } from '../../db';
import type { ApiHandler } from '../../types/api-request';
import { getDiscover } from './guest.discover';
import { countGuestItems, getGuestItem, listGuestFeeds, listGuestItems } from './guest.service';
import { parseItemRef } from '../items/items.validation';
import { parseGuestCountsQuery, parseGuestListQuery, parseGuestScopeQuery } from './guest.validation';

/**
 * GET /api/guest/items?feed=|category=&order=&limit=&cursor=: one page of the guest catalogue's items. Public.
 *
 * @param db - Database to read.
 * @returns The handler; it answers with the page, the next page's cursor and `asOf`, cacheable for 5 minutes; 400 for
 * a bad query, 404 for a feed or category that isn't in the catalogue (never cached).
 */
export function listGuestItemsController(db: Database): ApiHandler<ItemListResponse> {
    return async (req, res) => {
        const page = await listGuestItems(db, parseGuestListQuery(req.query));

        res.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
        res.json(page);
    };
}

/**
 * GET /api/guest/items/:id?feed=|category=: one catalogue item with its content, and its neighbours in that list. Public.
 *
 * @param db - Database to read.
 * @returns The handler; it answers with the item, `newer` and `older`, cacheable for 5 minutes; 400 for a bad query,
 * 404 `item_not_found` unless it is in the catalogue and the last 30 days (never cached).
 */
export function getGuestItemController(db: Database): ApiHandler<ItemResponse, { id: string }> {
    return async (req, res) => {
        const response = await getGuestItem(db, parseItemRef(req.params.id), parseGuestScopeQuery(req.query));

        res.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
        res.json(response);
    };
}

/**
 * GET /api/guest/items/counts?since=: the catalogue's item counts, and how many were first seen since `since`. Public.
 *
 * @remarks Caches key on the raw URL, so the client (FRR-35) must floor `since` to the minute for answers to share a key.
 * @param db - Database to read.
 * @returns The handler; it answers with the counts, cacheable for 5 minutes; 400 for a missing or invalid `since`.
 */
export function countGuestItemsController(db: Database): ApiHandler<ItemCountsResponse> {
    return async (req, res) => {
        const counts = await countGuestItems(db, parseGuestCountsQuery(req.query));

        res.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
        res.json(counts);
    };
}

/**
 * GET /api/guest/feeds: the catalogue's feeds in catalogue order. Public.
 *
 * @param db - Database to read.
 * @returns The handler; it answers with the feeds, cacheable for 5 minutes.
 */
export function listGuestFeedsController(db: Database): ApiHandler<GuestFeedListResponse> {
    return async (_req, res) => {
        const feeds = await listGuestFeeds(db);

        res.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
        res.json({ feeds });
    };
}

/**
 * GET /api/guest/discover: every catalogue category with its working feeds and their newest stories. Public.
 *
 * @param db - Database to read.
 * @returns The handler; it answers with the categories, cacheable for 5 minutes.
 */
export function getDiscoverController(db: Database): ApiHandler<DiscoverResponse> {
    return async (_req, res) => {
        const discover = await getDiscover(db);

        res.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
        res.json(discover);
    };
}
