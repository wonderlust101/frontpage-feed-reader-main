import { Router, type RequestHandler } from 'express';
import type { Database } from '../../db';
import { inTurn } from '../../middleware/in-turn';
import { requireShownReader } from '../../middleware/require-auth';
import { listDevicesController, signOutDeviceController, signOutOtherDevicesController } from './devices.controller';

/**
 * The router for /api/devices: where a signed-in reader is signed in, and signing those out. Every route needs a session;
 * none fetches anything, so there's no rate limit.
 *
 * @param db - Database the controllers use.
 * @param requireAuth - The sign-in guard.
 * @returns The router.
 */
export function devicesRouter(db: Database, requireAuth: RequestHandler): Router {
    const router = Router();

    router.use(requireAuth);
    router.use(requireShownReader);
    router.get('/', listDevicesController(db));
    router.delete('/', inTurn(signOutOtherDevicesController(db)));
    router.delete('/:id', inTurn(signOutDeviceController(db)));

    return router;
}
