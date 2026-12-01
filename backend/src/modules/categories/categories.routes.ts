// /api/categories: a signed-in reader's categories. Every route needs a session; none fetches anything, so no rate limit.
// Fixed paths (/order, /delete, /restore) are registered before /:id, or Express would read them as a category id.

import { Router } from 'express';
import { requireAuth } from '../../middleware/require-auth';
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

export const categoriesRouter = Router();

categoriesRouter.use(requireAuth);
categoriesRouter.get('/', listCategoriesController);
categoriesRouter.post('/', createCategoryController);
categoriesRouter.put('/order', reorderCategoriesController);
categoriesRouter.post('/delete', deleteCategoriesController);
categoriesRouter.post('/restore', restoreCategoriesController);
categoriesRouter.get('/:id', getCategoryController);
categoriesRouter.patch('/:id', updateCategoryController);
categoriesRouter.delete('/:id', deleteCategoryController);
