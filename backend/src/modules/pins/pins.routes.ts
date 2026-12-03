// /api/pins: a signed-in reader's pinned categories and feeds. Every route needs a session; none fetches anything, so no
// rate limit. Reading pins needs no route: each category and subscription carries its pinPosition.

import { Router, type RequestHandler } from 'express';
import type { Database } from '../../db';
import { pinController, reorderPinsController, unpinController } from './pins.controller';

export function pinsRouter(db: Database, requireAuth: RequestHandler): Router {
    const router = Router();

    router.use(requireAuth);
    router.post('/', pinController(db));
    router.post('/delete', unpinController(db));
    router.put('/order', reorderPinsController(db));

    return router;
}
