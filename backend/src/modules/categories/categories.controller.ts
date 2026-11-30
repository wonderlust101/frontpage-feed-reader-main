// HTTP in/out for /api/categories: validate the request, call the service as the signed-in reader, send the answer.
// No error handling here: thrown errors become JSON in middleware/error-handler.ts. requireAuth runs first (see the routes).

import type { Request, Response } from 'express';
import type { CategoryListResponse, CategoryResponse, DeleteCategoryResponse } from '@frontpage/shared';
import { requireDatabase } from '../../db';
import { currentUser } from '../../middleware/require-auth';
import { listCategories } from './categories.list';
import { createCategory, deleteCategory, getCategory, reorderCategories, restoreCategory, updateCategory } from './categories.service';
import {
    parseCategoryId,
    parseCategoryUndo,
    parseCreateCategoryRequest,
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

// DELETE /api/categories/:id: its feeds move to Uncategorized; answers with the `undo` for POST /api/categories/restore.
export async function deleteCategoryController(req: Request<{ id: string }>, res: Response) {
    const result = await deleteCategory(requireDatabase(), currentUser(res).id, parseCategoryId(req.params.id));

    res.json(result satisfies DeleteCategoryResponse);
}

// POST /api/categories/restore: the `undo` from DELETE, sent back unchanged. 201 when re-created, 200 when already back.
export async function restoreCategoryController(req: Request, res: Response) {
    const undo = parseCategoryUndo(req.body);
    const { category, created } = await restoreCategory(requireDatabase(), currentUser(res).id, undo);

    res.status(created ? 201 : 200).json({ category } satisfies CategoryResponse);
}
