import { Router, type RequestHandler } from 'express';
import { perUserRateLimit } from '../../middleware/rate-limit';
import { fetchFeedController } from './feeds.controller';

/**
 * The router for /api/fetch, which previews any feed URL without storing it.
 *
 * @remarks It makes the server fetch a URL the caller chose, so it needs a session and is limited to 30 calls per
 * reader per 10 minutes (counted per app: each router built gets its own counter).
 * @param requireAuth - The sign-in guard.
 * @returns The router.
 */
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
