// Unknown fields are dropped. Ids are lowercased, as Postgres returns them, so lists compare cleanly. An id in the URL
// that isn't a UUID is a 404, like another reader's id.

import {
    CATEGORY_COLORS,
    MAX_CATEGORIES,
    MAX_CATEGORY_NAME_LENGTH,
    MAX_UNDO_ENTRIES,
    type CategoriesUndo,
    type CategoryColor,
    type CategoryUndo,
    type CreateCategoryRequest,
    type DeleteCategoriesRequest,
    type ReorderCategoriesRequest,
    type UpdateCategoryRequest,
} from '@frontpage/shared';
import { requireJsonObject } from '../../lib/request-body';
import { isUuid, parseUuidList, requireUuid } from '../../lib/uuid';
import { BadRequestError } from '../../errors';
import { parsePinPosition } from '../pins/pins.validation';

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

    return { ids: parseUuidList(ids, 'ids', MAX_CATEGORIES, 1) };
}

export function parseDeleteCategoriesRequest(body: unknown): DeleteCategoriesRequest {
    const { ids } = requireJsonObject(body);

    return { ids: parseUuidList(ids, 'ids', MAX_CATEGORIES, 1) };
}

// The `undo` a delete answered with. It comes back from the client, so every field is checked again, and the feeds
// across all its categories are capped like the delete capped them.
export function parseCategoriesUndo(body: unknown): CategoriesUndo {
    const { deleted } = requireJsonObject(body);

    if (!Array.isArray(deleted) || deleted.length === 0 || deleted.length > MAX_CATEGORIES)
        throw new BadRequestError('bad_request', `deleted must be a list of 1 to ${MAX_CATEGORIES} categories`);

    const entries = deleted.map(parseCategoryUndo);
    const feedCount = entries.reduce((total, entry) => total + entry.feedIds.length, 0);

    if (new Set(entries.map((entry) => entry.category.id)).size !== entries.length)
        throw new BadRequestError('bad_request', 'deleted lists a category twice');

    if (feedCount > MAX_UNDO_ENTRIES)
        throw new BadRequestError('bad_request', `deleted holds more than ${MAX_UNDO_ENTRIES} feeds`);

    return { deleted: entries };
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

function parseCategoryUndo(entry: unknown): CategoryUndo {
    const fields = (entry ?? {}) as Record<string, unknown>;
    const category = (fields.category ?? {}) as Record<string, unknown>;
    const { id, position } = category;

    if (!isUuid(id))
        throw new BadRequestError('bad_request', 'category.id must be a category id');

    if (!isPosition(position))
        throw new BadRequestError('bad_request', 'category.position must be a whole number of 0 or more');

    return {
        category: {
            id: id.toLowerCase(),
            name: parseName(category.name),
            color: parseColor(category.color),
            position,
            pinPosition: parsePinPosition(category.pinPosition),
        },
        feedIds: parseUuidList(fields.feedIds, 'feedIds', MAX_UNDO_ENTRIES, 0),
    };
}

function isPosition(value: unknown): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_POSITION;
}
