import { Router, type RequestHandler } from 'express';
import type { Database } from '../../db';
import { inTurn } from '../../middleware/in-turn';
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
    router.post('/', inTurn(pinController(db)));
    router.post('/delete', inTurn(unpinController(db)));
    router.put('/order', inTurn(reorderPinsController(db)));

    return router;
}
