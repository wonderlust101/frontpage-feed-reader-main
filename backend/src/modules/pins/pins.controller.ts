// HTTP in/out for /api/pins: validate the request, call the service as the signed-in reader, answer 204.
// No error handling here: thrown errors become JSON in middleware/error-handler.ts. requireAuth runs first (see the routes).

import type { Request, Response } from 'express';
import { requireDatabase } from '../../db';
import { currentUser } from '../../middleware/require-auth';
import { pinTargets, reorderPins, unpinTargets } from './pins.service';
import { parsePinsRequest } from './pins.validation';

// POST /api/pins { pins }: pins them after the last pin.
export async function pinController(req: Request, res: Response) {
    const { pins } = parsePinsRequest(req.body);

    await pinTargets(requireDatabase(), currentUser(res).id, pins);

    res.status(204).end();
}

// POST /api/pins/delete { pins }: unpins them.
export async function unpinController(req: Request, res: Response) {
    const { pins } = parsePinsRequest(req.body);

    await unpinTargets(requireDatabase(), currentUser(res).id, pins);

    res.status(204).end();
}

// PUT /api/pins/order { pins }: every pinned category and feed, in the new order.
export async function reorderPinsController(req: Request, res: Response) {
    const { pins } = parsePinsRequest(req.body);

    await reorderPins(requireDatabase(), currentUser(res).id, pins);

    res.status(204).end();
}
