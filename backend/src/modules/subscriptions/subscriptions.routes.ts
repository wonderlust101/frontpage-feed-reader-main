import { Router, type RequestHandler } from 'express';
import type { Database } from '../../db';
import { inTurn } from '../../middleware/in-turn';
import { perUserRateLimit } from '../../middleware/rate-limit';
import {
    followCatalogueController,
    listSubscriptionsController,
    moveSubscriptionsController,
    removeSubscriptionsController,
    restoreSubscriptionsController,
    retrySubscriptionController,
    setLayoutsController,
    subscribeController,
    updateSubscriptionController,
} from './subscriptions.controller';

/**
 * The router for /api/subscriptions: a signed-in reader's feeds. Every route needs a session.
 *
 * @remarks Three routes are also limited per reader: subscribing to 30 calls per 10 minutes (a feed already
 * followed counts too: it can take a download to find out), retrying a failing feed to 10, following catalogue feeds,
 * which fetches nothing, to 120 (counted per app: each router built gets its own counters). Fixed paths (/catalogue, /category, /delete, /restore) are
 * registered before /:id, or Express would read them as a subscription id.
 * @param db - Database the controllers use.
 * @param requireAuth - The sign-in guard.
 * @returns The router.
 */
export function subscriptionsRouter(db: Database, requireAuth: RequestHandler): Router {
    const router = Router();
    const subscribeRateLimit = perUserRateLimit({
        limit: 30,
        windowMs: 10 * 60 * 1000,
        message: 'Too many feeds looked up at once. Try again in a few minutes.',
    });
    const retryRateLimit = perUserRateLimit({
        limit: 10,
        windowMs: 10 * 60 * 1000,
        message: 'Too many retries at once. Try again in a few minutes.',
    });
    const catalogueRateLimit = perUserRateLimit({
        limit: 120,
        windowMs: 10 * 60 * 1000,
        message: 'Too many feeds followed at once. Try again in a few minutes.',
    });

    router.use(requireAuth);
    router.get('/', listSubscriptionsController(db));
    router.post('/', subscribeRateLimit, subscribeController(db));
    router.post('/catalogue', catalogueRateLimit, inTurn(followCatalogueController(db)));
    router.put('/category', inTurn(moveSubscriptionsController(db)));
    router.put('/layout', inTurn(setLayoutsController(db)));
    router.post('/delete', inTurn(removeSubscriptionsController(db)));
    router.post('/restore', inTurn(restoreSubscriptionsController(db)));
    router.patch('/:id', inTurn(updateSubscriptionController(db)));
    router.post('/:id/retry', retryRateLimit, retrySubscriptionController(db));

    return router;
}
