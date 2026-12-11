import { Router, type RequestHandler } from 'express';
import type { Database } from '../../db';
import { getPreferencesController, updatePreferencesController } from './preferences.controller';

/**
 * The router for /api/preferences: a signed-in reader's settings. Every route needs a session; none fetches anything,
 * so there's no rate limit.
 *
 * @param db - Database the controllers use.
 * @param requireAuth - The sign-in guard.
 * @returns The router.
 */
export function preferencesRouter(db: Database, requireAuth: RequestHandler): Router {
    const router = Router();

    router.use(requireAuth);
    router.get('/', getPreferencesController(db));
    router.patch('/', updatePreferencesController(db));

    return router;
}
