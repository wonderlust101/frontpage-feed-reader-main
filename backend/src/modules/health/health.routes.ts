import { Router } from 'express';
import type { Database } from '../../db';
import { healthController } from './health.controller';

/**
 * The router for /api/health.
 *
 * @param db - The database to check.
 * @returns The router.
 */
export function healthRouter(db: Database): Router {
    const router = Router();

    router.get('/', healthController(db));

    return router;
}
