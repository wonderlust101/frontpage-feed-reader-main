// /api/categories: a signed-in reader's categories. Every route needs a session; none fetches anything, so no rate limit.
// Fixed paths (/order, /delete, /restore) are registered before /:id, or Express would read them as a category id.

import { Router, type RequestHandler } from 'express';
import type { Database } from '../../db';
import {
    createCategoryController,
    deleteCategoriesController,
    deleteCategoryController,
    getCategoryController,
    listCategoriesController,
    reorderCategoriesController,
    restoreCategoriesController,
    updateCategoryController,
} from './categories.controller';

export function categoriesRouter(db: Database, requireAuth: RequestHandler): Router {
    const router = Router();

    router.use(requireAuth);
    router.get('/', listCategoriesController(db));
    router.post('/', createCategoryController(db));
    router.put('/order', reorderCategoriesController(db));
    router.post('/delete', deleteCategoriesController(db));
    router.post('/restore', restoreCategoriesController(db));
    router.get('/:id', getCategoryController(db));
    router.patch('/:id', updateCategoryController(db));
    router.delete('/:id', deleteCategoryController(db));

    return router;
}
