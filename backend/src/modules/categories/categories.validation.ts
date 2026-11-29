// Unknown fields are dropped. Ids are lowercased, as Postgres returns them, so lists compare cleanly. An id in the URL
// that isn't a UUID is a 404, like another reader's id.

import {
    CATEGORY_COLORS,
    MAX_CATEGORIES,
    MAX_CATEGORY_NAME_LENGTH,
    MAX_UNDO_ENTRIES,
    type CategoryColor,
    type CategoryUndo,
    type CreateCategoryRequest,
    type ReorderCategoriesRequest,
    type UpdateCategoryRequest,
} from '@frontpage/shared';
import { requireJsonObject } from '../../lib/request-body';
import { isUuid, requireUuid } from '../../lib/uuid';
import { BadRequestError } from '../../errors';

// Postgres's integer maximum, less the 1 a restore adds when it shifts the categories after it.
const MAX_POSITION = 2 ** 31 - 2;

export function parseCategoryId(value: string): string {
    return requireUuid(value, 'category_not_found', 'Category not found').toLowerCase();
}

export function parseCreateCategoryRequest(body: unknown): CreateCategoryRequest {
    const fields = requireJsonObject(body);
    const request: CreateCategoryRequest = { name: parseName(fields.name) };

    if (fields.color !== undefined)
        request.color = parseColor(fields.color);

    return request;
}

export function parseUpdateCategoryRequest(body: unknown): UpdateCategoryRequest {
    const fields = requireJsonObject(body);
    const changes: UpdateCategoryRequest = {};

    if (fields.name !== undefined)
        changes.name = parseName(fields.name);

    if (fields.color !== undefined)
        changes.color = parseColor(fields.color);

    if (Object.keys(changes).length === 0)
        throw new BadRequestError('bad_request', 'Send name, color or both');

    return changes;
}

export function parseReorderRequest(body: unknown): ReorderCategoriesRequest {
    const { ids } = requireJsonObject(body);

    return { ids: parseIdList(ids, 'ids', MAX_CATEGORIES, 1) };
}

// The body DELETE answered with; it comes back from the client, so every field is checked again.
export function parseCategoryUndo(body: unknown): CategoryUndo {
    const fields = requireJsonObject(body);
    const category = (fields.category ?? {}) as Record<string, unknown>;
    const { id, position } = category;

    if (!isUuid(id))
        throw new BadRequestError('bad_request', 'category.id must be a category id');

    if (typeof position !== 'number' || !Number.isInteger(position) || position < 0 || position > MAX_POSITION)
        throw new BadRequestError('bad_request', 'category.position must be a whole number of 0 or more');

    return {
        category: { id: id.toLowerCase(), name: parseName(category.name), color: parseColor(category.color), position },
        feedIds: parseIdList(fields.feedIds, 'feedIds', MAX_UNDO_ENTRIES, 0),
    };
}

// Trimmed; throws `bad_request` when empty or longer than MAX_CATEGORY_NAME_LENGTH.
function parseName(value: unknown): string {
    const name = typeof value === 'string' ? value.trim() : '';

    if (!name || name.length > MAX_CATEGORY_NAME_LENGTH)
        throw new BadRequestError('bad_request', `name must be 1 to ${MAX_CATEGORY_NAME_LENGTH} characters`);

    return name;
}

// A brand field id, or null for "No color". The frontend's own "none" id is not stored.
function parseColor(value: unknown): CategoryColor | null {
    if (value === null || isCategoryColor(value))
        return value;

    throw new BadRequestError('bad_request', `color must be null or one of ${CATEGORY_COLORS.join(', ')}`);
}

function isCategoryColor(value: unknown): value is CategoryColor {
    return CATEGORY_COLORS.some((color) => color === value);
}

// Lowercased, distinct UUIDs; throws `bad_request` for anything else or a list outside min..max.
function parseIdList(value: unknown, name: string, max: number, min: number): string[] {
    if (!Array.isArray(value) || value.length < min || value.length > max || !value.every(isUuid))
        throw new BadRequestError('bad_request', `${name} must be a list of ${min} to ${max} ids`);

    const ids = value.map((id) => id.toLowerCase());

    if (new Set(ids).size !== ids.length)
        throw new BadRequestError('bad_request', `${name} lists an id twice`);

    return ids;
}
