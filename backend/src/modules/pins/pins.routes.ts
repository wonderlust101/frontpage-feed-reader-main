import { Router, type RequestHandler } from 'express';
import type { Database } from '../../db';
import { pinController, reorderPinsController, unpinController } from './pins.controller';

/**
 * The router for /api/pins: a signed-in reader's pinned categories and feeds. Every route needs a session; none fetches
 * anything, so there's no rate limit. Reading pins needs no route: each category and subscription carries its
 * pinPosition.
 *
 * @param db - Database the controllers use.
 * @param requireAuth - The sign-in guard.
 * @returns The router.
 */
export function pinsRouter(db: Database, requireAuth: RequestHandler): Router {
    const router = Router();

    router.use(requireAuth);
    router.post('/', pinController(db));
    router.post('/delete', unpinController(db));
    router.put('/order', reorderPinsController(db));

    return router;
}
