// /api/categories: a signed-in reader's categories. Every route needs a session; none fetches anything, so no rate limit.
// Fixed paths (/order, /restore) are registered before /:id, or Express would read them as a category id.

import { Router } from 'express';
import { requireAuth } from '../../middleware/require-auth';
import {
    createCategoryController,
    deleteCategoryController,
    getCategoryController,
    listCategoriesController,
    reorderCategoriesController,
    restoreCategoryController,
    updateCategoryController,
} from './categories.controller';

export const categoriesRouter = Router();

categoriesRouter.use(requireAuth);
categoriesRouter.get('/', listCategoriesController);
categoriesRouter.post('/', createCategoryController);
categoriesRouter.put('/order', reorderCategoriesController);
categoriesRouter.post('/restore', restoreCategoryController);
categoriesRouter.get('/:id', getCategoryController);
categoriesRouter.patch('/:id', updateCategoryController);
categoriesRouter.delete('/:id', deleteCategoryController);
