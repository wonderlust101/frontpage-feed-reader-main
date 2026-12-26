import { Router, type RequestHandler } from 'express';
import type { Database } from '../../db';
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

    // The list has IP addresses, which don't belong in a browser's disk cache.
    router.use((_req, res, next) => {
        res.set('Cache-Control', 'no-store');
        next();
    });
    router.use(requireAuth);
    router.use(requireShownReader);
    router.get('/', listDevicesController(db));
    router.delete('/', signOutOtherDevicesController(db));
    router.delete('/:id', signOutDeviceController(db));

    return router;
}
