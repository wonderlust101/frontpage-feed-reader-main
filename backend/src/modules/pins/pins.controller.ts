// HTTP in/out for /api/pins: validate the request, call the service as the signed-in reader, answer 204.
// No error handling here: thrown errors become JSON in middleware/error-handler.ts. requireAuth runs first (see the routes).

import type { Response } from 'express';
import { pinsBody } from '@frontpage/shared/requests';
import { requireDatabase } from '../../db';
import { parseInput } from '../../lib/validation';
import { currentUser } from '../../middleware/require-auth';
import type { ApiRequest } from '../../types/api-request';
import { pinTargets, reorderPins, unpinTargets } from './pins.service';

// POST /api/pins { pins }: pins them after the last pin.
export async function pinController(req: ApiRequest, res: Response<void>) {
    const { pins } = parseInput(pinsBody, req.body);

    await pinTargets(requireDatabase(), currentUser(res).id, pins);

    res.status(204).end();
}

// POST /api/pins/delete { pins }: unpins them.
export async function unpinController(req: ApiRequest, res: Response<void>) {
    const { pins } = parseInput(pinsBody, req.body);

    await unpinTargets(requireDatabase(), currentUser(res).id, pins);

    res.status(204).end();
}

// PUT /api/pins/order { pins }: every pinned category and feed, in the new order.
export async function reorderPinsController(req: ApiRequest, res: Response<void>) {
    const { pins } = parseInput(pinsBody, req.body);

    await reorderPins(requireDatabase(), currentUser(res).id, pins);

    res.status(204).end();
}
