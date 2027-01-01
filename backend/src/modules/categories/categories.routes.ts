import { Router, type RequestHandler } from 'express';
import type { Database } from '../../db';
import { inTurn } from '../../middleware/in-turn';
import {
    createCategoryController,
    deleteCategoriesController,
    getCategoryController,
    listCategoriesController,
    reorderCategoriesController,
    restoreCategoriesController,
    updateCategoryController,
} from './categories.controller';

/**
 * The router for /api/categories: a signed-in reader's categories. Every route needs a session; none fetches anything,
 * so there's no rate limit.
 *
 * @remarks Fixed paths (/order, /delete, /restore) are registered before /:id, or Express would read them as a
 * category id.
 * @param db - Database the controllers use.
 * @param requireAuth - The sign-in guard.
 * @returns The router.
 */
export function categoriesRouter(db: Database, requireAuth: RequestHandler): Router {
    const router = Router();

    router.use(requireAuth);
    router.get('/', listCategoriesController(db));
    router.post('/', inTurn(createCategoryController(db)));
    router.put('/order', inTurn(reorderCategoriesController(db)));
    router.post('/delete', inTurn(deleteCategoriesController(db)));
    router.post('/restore', inTurn(restoreCategoriesController(db)));
    router.get('/:id', getCategoryController(db));
    router.patch('/:id', inTurn(updateCategoryController(db)));

    return router;
}
