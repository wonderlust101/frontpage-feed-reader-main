// HTTP in/out for /api/pins: validate the request, call the service as the signed-in reader, answer 204.
// No error handling here: thrown errors become JSON in middleware/error-handler.ts. requireAuth runs first (see the routes).

import { pinsBody } from '@frontpage/shared/requests';
import type { Database } from '../../db';
import { parseInput } from '../../lib/validation';
import { currentUser } from '../../middleware/require-auth';
import type { ApiHandler } from '../../types/api-request';
import { pinTargets, reorderPins, unpinTargets } from './pins.service';

// POST /api/pins { pins }: pins them after the last pin.
export function pinController(db: Database): ApiHandler<void> {
    return async (req, res) => {
        const { pins } = parseInput(pinsBody, req.body);

        await pinTargets(db, currentUser(res).id, pins);

        res.status(204).end();
    };
}

// POST /api/pins/delete { pins }: unpins them.
export function unpinController(db: Database): ApiHandler<void> {
    return async (req, res) => {
        const { pins } = parseInput(pinsBody, req.body);

        await unpinTargets(db, currentUser(res).id, pins);

        res.status(204).end();
    };
}

// PUT /api/pins/order { pins }: every pinned category and feed, in the new order.
export function reorderPinsController(db: Database): ApiHandler<void> {
    return async (req, res) => {
        const { pins } = parseInput(pinsBody, req.body);

        await reorderPins(db, currentUser(res).id, pins);

        res.status(204).end();
    };
}
