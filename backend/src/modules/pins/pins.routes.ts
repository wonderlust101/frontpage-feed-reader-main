// /api/pins: a signed-in reader's pinned categories and feeds. Every route needs a session; none fetches anything, so no
// rate limit. Reading pins needs no route: each category and subscription carries its pinPosition.

import { Router } from 'express';
import { requireAuth } from '../../middleware/require-auth';
import { pinController, reorderPinsController, unpinController } from './pins.controller';

export const pinsRouter = Router();

pinsRouter.use(requireAuth);
pinsRouter.post('/', pinController);
pinsRouter.post('/delete', unpinController);
pinsRouter.put('/order', reorderPinsController);
