import { requireId } from '../../lib/validation';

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
