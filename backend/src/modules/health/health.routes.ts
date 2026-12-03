import { Router } from 'express';
import type { Database } from '../../db';
import { healthController } from './health.controller';

export function healthRouter(db: Database): Router {
    const router = Router();

    router.get('/', healthController(db));

    return router;
}
