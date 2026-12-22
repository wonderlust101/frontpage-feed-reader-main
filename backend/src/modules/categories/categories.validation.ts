import { SLUG_MAX_LENGTH, SLUG_PATTERN } from '@frontpage/shared';
import { uuid } from '@frontpage/shared/requests';
import { requireId } from '../../lib/validation';
import { categoryNotFoundError } from './categories.queries';
import type { CategoryRef } from './categories.types';

/**
 * Checks a category id from the URL. Request bodies are checked with the schemas in `@frontpage/shared/requests`.
 *
 * @param value - The id as the URL has it.
 * @returns The id, lowercased.
 * @throws {NotFoundError} `category_not_found` (404) when it isn't a UUID, like another reader's id.
 */
export function parseCategoryId(value: string): string {
    return requireId(value, 'category_not_found', 'Category not found');
}

/**
 * Reads a category from an address part: its id, or its slug. Only reads resolve slugs; changes take the id.
 *
 * @param value - The id or slug as the URL has it.
 * @returns The reference to look up.
 * @throws {NotFoundError} `category_not_found` (404) when it's neither, like another reader's slug.
 */
export function parseCategoryRef(value: string): CategoryRef {
    const id = uuid.safeParse(value);

    if (id.success)
        return { id: id.data };

    if (SLUG_PATTERN.test(value) && value.length <= SLUG_MAX_LENGTH)
        return { slug: value };

    throw categoryNotFoundError();
}
