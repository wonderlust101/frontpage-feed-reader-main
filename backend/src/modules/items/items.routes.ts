// /api/items: the articles of a signed-in reader's feeds. Every route needs a session.
// Fixed paths (/counts, /read, …) must be registered before /:id, or Express would read them as an item id.

import { Router, type RequestHandler } from 'express';
import type { Database } from '../../db';
import {
    countItemsController,
    getItemController,
    listItemsController,
    markAllReadController,
    markItemsReadController,
    undoMarkAllReadController,
} from './items.controller';

export function itemsRouter(db: Database, requireAuth: RequestHandler): Router {
    const router = Router();

    router.use(requireAuth);
    router.get('/', listItemsController(db));
    router.get('/counts', countItemsController(db));
    router.put('/read', markItemsReadController(db));
    router.post('/mark-all-read', markAllReadController(db));
    router.post('/mark-all-read/undo', undoMarkAllReadController(db));
    router.get('/:id', getItemController(db));

    return router;
}
