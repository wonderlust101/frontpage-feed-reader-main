import { Router, type Request } from 'express';
import type { Database } from '../../db';
import { perIpRateLimit } from '../../middleware/rate-limit';
import { countGuestItemsController, getDiscoverController, getGuestItemController, listGuestFeedsController, listGuestItemsController } from './guest.controller';
import { isGuestServerKey } from './guest.validation';

/**
 * The router for /api/guest: the guest catalogue's feeds and articles, for visitors who aren't signed in. Public: it never reads
 * or sets the session, so the answer is the same signed in or out.
 *
 * @param db - Database the controllers use.
 * @returns The router.
 */
export function guestRouter(db: Database): Router {
    const router = Router();
    const perMinute = {
        windowMs: 60_000,
        message: 'Too many requests. Try again in a minute.',
        skip: (req: Request) => isGuestServerKey(req.get('X-Guest-Server-Key')),
    };

    // First, so that a 429 carries them too; controllers make a 200 public, so no error answer is ever cached.
    router.use((_req, res, next) => {
        res.set({ 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' });
        next();
    });
    router.use(perIpRateLimit({ limit: 300, ...perMinute }));
    router.get('/feeds', listGuestFeedsController(db));
    // The heaviest guest read, and only the site's own server needs it.
    router.get('/discover', perIpRateLimit({ limit: 30, ...perMinute }), getDiscoverController(db));
    router.get('/items', listGuestItemsController(db));
    // Fixed paths under /items go before /items/:id, or Express would read them as an item id.
    router.get('/items/counts', countGuestItemsController(db));
    router.get('/items/:id', getGuestItemController(db));

    return router;
}
