import type { ItemListResponse } from '@frontpage/shared';
import type { Database } from '../../db';
import type { ApiHandler } from '../../types/api-request';
import { listGuestItems } from './guest.service';
import { parseGuestListQuery } from './guest.validation';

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
