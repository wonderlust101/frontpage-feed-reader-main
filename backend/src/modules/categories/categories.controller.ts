// HTTP in/out for /api/categories: validate the request, call the service as the signed-in reader, send the answer.
// No error handling here: thrown errors become JSON in middleware/error-handler.ts. requireAuth runs first (see the routes).

import type { Response } from 'express';
import type {
    CategoryListResponse,
    CategoryResponse,
    DeleteCategoriesResponse,
    DeleteCategoryResponse,
    RestoreCategoriesResponse,
} from '@frontpage/shared';
import { categoriesUndoBody, categoryIdsBody, createCategoryBody, updateCategoryBody } from '@frontpage/shared/requests';
import { requireDatabase } from '../../db';
import { parseInput } from '../../lib/validation';
import { currentUser } from '../../middleware/require-auth';
import type { ApiRequest } from '../../types/api-request';
import { listCategories } from './categories.list';
import { createCategory, deleteCategories, getCategory, reorderCategories, restoreCategories, updateCategory } from './categories.service';
import { parseCategoryId } from './categories.validation';

// GET /api/categories: the reader's categories in order, with unread counts and Uncategorized's.
export async function listCategoriesController(_req: ApiRequest, res: Response<CategoryListResponse>) {
    const list = await listCategories(requireDatabase(), currentUser(res).id);

    res.json(list);
}

// GET /api/categories/:id: one of the reader's categories, without counts (another reader's or a missing one → 404).
export async function getCategoryController(req: ApiRequest<{ id: string }>, res: Response<CategoryResponse>) {
    const category = await getCategory(requireDatabase(), currentUser(res).id, parseCategoryId(req.params.id));

    res.json({ category });
}

// POST /api/categories { name, color? }: answers 201 with the new category, last in the list.
export async function createCategoryController(req: ApiRequest, res: Response<CategoryResponse>) {
    const input = parseInput(createCategoryBody, req.body);
    const category = await createCategory(requireDatabase(), currentUser(res).id, input);

    res.status(201).json({ category });
}

// PATCH /api/categories/:id { name?, color? }: answers with the updated category.
export async function updateCategoryController(req: ApiRequest<{ id: string }>, res: Response<CategoryResponse>) {
    const id = parseCategoryId(req.params.id);
    const changes = parseInput(updateCategoryBody, req.body);
    const category = await updateCategory(requireDatabase(), currentUser(res).id, id, changes);

    res.json({ category });
}

// PUT /api/categories/order { ids }: answers 204 with no body.
export async function reorderCategoriesController(req: ApiRequest, res: Response<void>) {
    const { ids } = parseInput(categoryIdsBody, req.body);

    await reorderCategories(requireDatabase(), currentUser(res).id, ids);
    res.status(204).end();
}

// DELETE /api/categories/:id: its feeds move to Uncategorized; answers with its `undo` (POST /api/categories/restore
// takes it inside `{ deleted: [undo] }`).
export async function deleteCategoryController(req: ApiRequest<{ id: string }>, res: Response<DeleteCategoryResponse>) {
    const { undo } = await deleteCategories(requireDatabase(), currentUser(res).id, [parseCategoryId(req.params.id)]);

    res.json({ undo: undo?.deleted[0] ?? null });
}

// POST /api/categories/delete { ids }: all of them or none; their feeds move to Uncategorized; answers with the `undo`.
export async function deleteCategoriesController(req: ApiRequest, res: Response<DeleteCategoriesResponse>) {
    const { ids } = parseInput(categoryIdsBody, req.body);
    const result = await deleteCategories(requireDatabase(), currentUser(res).id, ids);

    res.json(result);
}

// POST /api/categories/restore: a delete's `undo` sent back unchanged. 200 with the categories back and the ones that
// couldn't come back, even when some failed.
export async function restoreCategoriesController(req: ApiRequest, res: Response<RestoreCategoriesResponse>) {
    const undo = parseInput(categoriesUndoBody, req.body);
    const result = await restoreCategories(requireDatabase(), currentUser(res).id, undo);

    res.json(result);
}
