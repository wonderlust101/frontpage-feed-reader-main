// /api/fetch previews any feed URL without storing it. It makes the server fetch a URL the caller chose, so it needs a
// session and is limited to 30 calls per reader per 10 minutes.

import { Router, type RequestHandler } from 'express';
import { perUserRateLimit } from '../../middleware/rate-limit';
import { fetchFeedController } from './feeds.controller';

// The limit counts per app, so each router built gets its own counter.
export function feedsRouter(requireAuth: RequestHandler): Router {
    const router = Router();
    const fetchRateLimit = perUserRateLimit({
        limit: 30,
        windowMs: 10 * 60 * 1000,
        message: 'Too many feed previews. Try again in a few minutes.',
    });

    router.use(requireAuth);
    router.get('/', fetchRateLimit, fetchFeedController);

    return router;
}
