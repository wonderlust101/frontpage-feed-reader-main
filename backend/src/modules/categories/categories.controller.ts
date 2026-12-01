// HTTP in/out for /api/categories: validate the request, call the service as the signed-in reader, send the answer.
// No error handling here: thrown errors become JSON in middleware/error-handler.ts. requireAuth runs first (see the routes).

import type { Request, Response } from 'express';
import type {
    CategoryListResponse,
    CategoryResponse,
    DeleteCategoriesResponse,
    DeleteCategoryResponse,
    RestoreCategoriesResponse,
} from '@frontpage/shared';
import { requireDatabase } from '../../db';
import { currentUser } from '../../middleware/require-auth';
import { listCategories } from './categories.list';
import { createCategory, deleteCategories, getCategory, reorderCategories, restoreCategories, updateCategory } from './categories.service';
import {
    parseCategoriesUndo,
    parseCategoryId,
    parseCreateCategoryRequest,
    parseDeleteCategoriesRequest,
    parseReorderRequest,
    parseUpdateCategoryRequest,
} from './categories.validation';

// GET /api/categories: the reader's categories in order, with unread counts and Uncategorized's.
export async function listCategoriesController(_req: Request, res: Response) {
    const list = await listCategories(requireDatabase(), currentUser(res).id);

    res.json(list satisfies CategoryListResponse);
}

// GET /api/categories/:id: one of the reader's categories, without counts (another reader's or a missing one → 404).
export async function getCategoryController(req: Request<{ id: string }>, res: Response) {
    const category = await getCategory(requireDatabase(), currentUser(res).id, parseCategoryId(req.params.id));

    res.json({ category } satisfies CategoryResponse);
}

// POST /api/categories { name, color? }: answers 201 with the new category, last in the list.
export async function createCategoryController(req: Request, res: Response) {
    const input = parseCreateCategoryRequest(req.body);
    const category = await createCategory(requireDatabase(), currentUser(res).id, input);

    res.status(201).json({ category } satisfies CategoryResponse);
}

// PATCH /api/categories/:id { name?, color? }: answers with the updated category.
export async function updateCategoryController(req: Request<{ id: string }>, res: Response) {
    const id = parseCategoryId(req.params.id);
    const changes = parseUpdateCategoryRequest(req.body);
    const category = await updateCategory(requireDatabase(), currentUser(res).id, id, changes);

    res.json({ category } satisfies CategoryResponse);
}

// PUT /api/categories/order { ids }: answers 204 with no body.
export async function reorderCategoriesController(req: Request, res: Response) {
    const { ids } = parseReorderRequest(req.body);

    await reorderCategories(requireDatabase(), currentUser(res).id, ids);
    res.status(204).end();
}

// DELETE /api/categories/:id: its feeds move to Uncategorized; answers with its `undo` (POST /api/categories/restore
// takes it inside `{ deleted: [undo] }`).
export async function deleteCategoryController(req: Request<{ id: string }>, res: Response) {
    const { undo } = await deleteCategories(requireDatabase(), currentUser(res).id, [parseCategoryId(req.params.id)]);

    res.json({ undo: undo?.deleted[0] ?? null } satisfies DeleteCategoryResponse);
}

// POST /api/categories/delete { ids }: all of them or none; their feeds move to Uncategorized; answers with the `undo`.
export async function deleteCategoriesController(req: Request, res: Response) {
    const { ids } = parseDeleteCategoriesRequest(req.body);
    const result = await deleteCategories(requireDatabase(), currentUser(res).id, ids);

    res.json(result satisfies DeleteCategoriesResponse);
}

// POST /api/categories/restore: a delete's `undo` sent back unchanged. 200 with the categories back and the ones that
// couldn't come back, even when some failed.
export async function restoreCategoriesController(req: Request, res: Response) {
    const undo = parseCategoriesUndo(req.body);
    const result = await restoreCategories(requireDatabase(), currentUser(res).id, undo);

    res.json(result satisfies RestoreCategoriesResponse);
}
