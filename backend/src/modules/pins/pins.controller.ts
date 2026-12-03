import { pinsBody } from '@frontpage/shared/requests';
import type { Database } from '../../db';
import { parseInput } from '../../lib/validation';
import { currentUser } from '../../middleware/require-auth';
import type { ApiHandler } from '../../types/api-request';
import { pinTargets, reorderPins, unpinTargets } from './pins.service';

/**
 * POST /api/pins { pins }: pins categories and feeds after the last pin.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with 204 and no body; 409 `pin_limit_reached` past MAX_PINS.
 */
export function pinController(db: Database): ApiHandler<void> {
    return async (req, res) => {
        const { pins } = parseInput(pinsBody, req.body);

        await pinTargets(db, currentUser(res).id, pins);

        res.status(204).end();
    };
}

/**
 * POST /api/pins/delete { pins }: unpins them.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with 204 and no body.
 */
export function unpinController(db: Database): ApiHandler<void> {
    return async (req, res) => {
        const { pins } = parseInput(pinsBody, req.body);

        await unpinTargets(db, currentUser(res).id, pins);

        res.status(204).end();
    };
}

/**
 * PUT /api/pins/order { pins }: every pinned category and feed, in the new order.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with 204 and no body; 409 `pins_changed` when the list isn't exactly the
 * reader's pins.
 */
export function reorderPinsController(db: Database): ApiHandler<void> {
    return async (req, res) => {
        const { pins } = parseInput(pinsBody, req.body);

        await reorderPins(db, currentUser(res).id, pins);

        res.status(204).end();
    };
}
