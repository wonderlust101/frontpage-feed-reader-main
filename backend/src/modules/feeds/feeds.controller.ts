import type { Response } from 'express';
import type { FetchFeedResponse } from '@frontpage/shared';
import { parseInput } from '../../lib/validation';
import type { ApiRequest } from '../../types/api-request';
import { getFeed } from './feeds.service';
import { fetchQuery } from './feeds.validation';

// The reader's browser may reuse a feed response for 5 minutes. `private`: the route needs a session, so shared caches must not keep it.
const CACHE_CONTROL = 'private, max-age=300';

/**
 * GET /api/fetch?url=…: fetches and normalizes one feed without storing it, passing on the feed's ETag and
 * Last-Modified.
 *
 * @param req - The request: `url` in the query, and the client's If-None-Match / If-Modified-Since.
 * @param res - Gets the feed, or a bodiless 304 when the client's copy is current.
 */
export async function fetchFeedController(req: ApiRequest, res: Response<FetchFeedResponse>): Promise<void> {
    const { url } = parseInput(fetchQuery, req.query);

    const result = await getFeed(url, {
        etag: req.get('if-none-match'),
        lastModified: req.get('if-modified-since'),
    });

    // Pass on the feed's ETag / Last-Modified so the client can ask "has it changed?" next time.
    if (result.cache.etag)
        res.set('ETag', result.cache.etag);

    if (result.cache.lastModified)
        res.set('Last-Modified', result.cache.lastModified);

    res.set('Cache-Control', CACHE_CONTROL);

    // When those headers match the request's If-None-Match / If-Modified-Since, Express turns this into a bodiless 304 itself (req.fresh).
    res.json(result);
}
