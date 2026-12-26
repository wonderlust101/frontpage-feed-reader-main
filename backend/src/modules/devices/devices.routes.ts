import { Router, type RequestHandler } from 'express';
import type { Database } from '../../db';
import { UnauthorizedError } from '../../errors';
import { currentUser } from '../../middleware/require-auth';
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

/**
 * Refuses a page that shows another reader's devices: one left open while somebody else signed in, in another tab. It would
 * sign out the wrong reader's devices, and say that the ones it shows are gone.
 *
 * @param req - Its `?reader=` is the id of the reader the page shows.
 * @param res - The response that requireAuth stored the session on.
 * @param next - Called when they are the same reader.
 * @throws {UnauthorizedError} `unauthorized` (401) when they aren't, or none is named: the site then loads the page afresh.
 */
function requireShownReader(...[req, res, next]: Parameters<RequestHandler>): void {
    if (req.query.reader !== currentUser(res).id)
        throw new UnauthorizedError('unauthorized', 'Someone else is signed in now');

    next();
}
