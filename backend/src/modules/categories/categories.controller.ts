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
import { createCategory, deleteCategories, getCategory, listCategories, reorderCategories, restoreCategories, updateCategory } from './categories.service';
import { parseCategoryId } from './categories.validation';

/**
 * GET /api/categories: the reader's categories in sidebar order.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with each category with its unread count, Uncategorized's count, each
 * feed's and the totals.
 */
export function listCategoriesController(db: Database): ApiHandler<CategoryListResponse> {
    return async (_req, res) => {
        const list = await listCategories(db, currentUser(res).id);

        res.json(list);
    };
}

/**
 * GET /api/categories/:id: one of the reader's categories, without counts.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with the category; 404 `category_not_found` for another reader's or a
 * missing one.
 */
export function getCategoryController(db: Database): ApiHandler<CategoryResponse, { id: string }> {
    return async (req, res) => {
        const category = await getCategory(db, currentUser(res).id, parseCategoryId(req.params.id));

        res.json({ category });
    };
}

/**
 * POST /api/categories { name, color? }: creates a category, last in the list.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with 201, the category and its URL in Location (GET /api/categories/:id); 409 when
 * the name is taken or the reader is at the limit.
 */
export function createCategoryController(db: Database): ApiHandler<CategoryResponse> {
    return async (req, res) => {
        const input = parseInput(createCategoryBody, req.body);
        const category = await createCategory(db, currentUser(res).id, input);

        res.status(201)
            .location(`${req.baseUrl}/${category.id}`)
            .json({ category });
    };
}

/**
 * PATCH /api/categories/:id { name?, color? }: renames or recolours a category.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with the updated category.
 */
export function updateCategoryController(db: Database): ApiHandler<CategoryResponse, { id: string }> {
    return async (req, res) => {
        const id = parseCategoryId(req.params.id);
        const changes = parseInput(updateCategoryBody, req.body);
        const category = await updateCategory(db, currentUser(res).id, id, changes);

        res.json({ category });
    };
}

/**
 * PUT /api/categories/order { ids }: puts every one of the reader's categories in the given order.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with 204 and no body; 409 `categories_changed` when the ids aren't exactly
 * theirs.
 */
export function reorderCategoriesController(db: Database): ApiHandler<void> {
    return async (req, res) => {
        const { ids } = parseInput(categoryIdsBody, req.body);

        await reorderCategories(db, currentUser(res).id, ids);
        res.status(204).end();
    };
}

/**
 * DELETE /api/categories/:id: deletes one category; its feeds move to Uncategorized.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with its `undo` (POST /api/categories/restore takes it inside
 * `{ deleted: [undo] }`).
 */
export function deleteCategoryController(db: Database): ApiHandler<DeleteCategoryResponse, { id: string }> {
    return async (req, res) => {
        const { undo } = await deleteCategories(db, currentUser(res).id, [parseCategoryId(req.params.id)]);

        res.json({ undo: undo?.deleted[0] ?? null });
    };
}

/**
 * POST /api/categories/delete { ids }: deletes all of them or none; their feeds move to Uncategorized.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with the `undo`.
 */
export function deleteCategoriesController(db: Database): ApiHandler<DeleteCategoriesResponse> {
    return async (req, res) => {
        const { ids } = parseInput(categoryIdsBody, req.body);
        const result = await deleteCategories(db, currentUser(res).id, ids);

        res.json(result);
    };
}

/**
 * POST /api/categories/restore: puts back what a delete removed; the client sends the delete's
 * `undo` back unchanged.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with 200, the categories back and the ones that couldn't come back, even
 * when some failed.
 */
export function restoreCategoriesController(db: Database): ApiHandler<RestoreCategoriesResponse> {
    return async (req, res) => {
        const undo = parseInput(categoriesUndoBody, req.body);
        const result = await restoreCategories(db, currentUser(res).id, undo);

        res.json(result);
    };
}
