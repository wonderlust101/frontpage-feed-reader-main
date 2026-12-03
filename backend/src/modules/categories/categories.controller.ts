// HTTP in/out for /api/categories: validate the request, call the service as the signed-in reader, send the answer.
// No error handling here: thrown errors become JSON in middleware/error-handler.ts. requireAuth runs first (see the routes).

import type {
    CategoryListResponse,
    CategoryResponse,
    DeleteCategoriesResponse,
    DeleteCategoryResponse,
    RestoreCategoriesResponse,
} from '@frontpage/shared';
import { categoriesUndoBody, categoryIdsBody, createCategoryBody, updateCategoryBody } from '@frontpage/shared/requests';
import type { Database } from '../../db';
import { parseInput } from '../../lib/validation';
import { currentUser } from '../../middleware/require-auth';
import type { ApiHandler } from '../../types/api-request';
import { listCategories } from './categories.list';
import { createCategory, deleteCategories, getCategory, reorderCategories, restoreCategories, updateCategory } from './categories.service';
import { parseCategoryId } from './categories.validation';

// GET /api/categories: the reader's categories in order, with unread counts and Uncategorized's.
export function listCategoriesController(db: Database): ApiHandler<CategoryListResponse> {
    return async (_req, res) => {
        const list = await listCategories(db, currentUser(res).id);

        res.json(list);
    };
}

// GET /api/categories/:id: one of the reader's categories, without counts (another reader's or a missing one → 404).
export function getCategoryController(db: Database): ApiHandler<CategoryResponse, { id: string }> {
    return async (req, res) => {
        const category = await getCategory(db, currentUser(res).id, parseCategoryId(req.params.id));

        res.json({ category });
    };
}

// POST /api/categories { name, color? }: answers 201 with the new category, last in the list.
export function createCategoryController(db: Database): ApiHandler<CategoryResponse> {
    return async (req, res) => {
        const input = parseInput(createCategoryBody, req.body);
        const category = await createCategory(db, currentUser(res).id, input);

        res.status(201).json({ category });
    };
}

// PATCH /api/categories/:id { name?, color? }: answers with the updated category.
export function updateCategoryController(db: Database): ApiHandler<CategoryResponse, { id: string }> {
    return async (req, res) => {
        const id = parseCategoryId(req.params.id);
        const changes = parseInput(updateCategoryBody, req.body);
        const category = await updateCategory(db, currentUser(res).id, id, changes);

        res.json({ category });
    };
}

// PUT /api/categories/order { ids }: answers 204 with no body.
export function reorderCategoriesController(db: Database): ApiHandler<void> {
    return async (req, res) => {
        const { ids } = parseInput(categoryIdsBody, req.body);

        await reorderCategories(db, currentUser(res).id, ids);
        res.status(204).end();
    };
}

// DELETE /api/categories/:id: its feeds move to Uncategorized; answers with its `undo` (POST /api/categories/restore
// takes it inside `{ deleted: [undo] }`).
export function deleteCategoryController(db: Database): ApiHandler<DeleteCategoryResponse, { id: string }> {
    return async (req, res) => {
        const { undo } = await deleteCategories(db, currentUser(res).id, [parseCategoryId(req.params.id)]);

        res.json({ undo: undo?.deleted[0] ?? null });
    };
}

// POST /api/categories/delete { ids }: all of them or none; their feeds move to Uncategorized; answers with the `undo`.
export function deleteCategoriesController(db: Database): ApiHandler<DeleteCategoriesResponse> {
    return async (req, res) => {
        const { ids } = parseInput(categoryIdsBody, req.body);
        const result = await deleteCategories(db, currentUser(res).id, ids);

        res.json(result);
    };
}

// POST /api/categories/restore: a delete's `undo` sent back unchanged. 200 with the categories back and the ones that
// couldn't come back, even when some failed.
export function restoreCategoriesController(db: Database): ApiHandler<RestoreCategoriesResponse> {
    return async (req, res) => {
        const undo = parseInput(categoriesUndoBody, req.body);
        const result = await restoreCategories(db, currentUser(res).id, undo);

        res.json(result);
    };
}
