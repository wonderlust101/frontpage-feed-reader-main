// An id in the URL that isn't a UUID is a 404, like another reader's id. Request bodies are checked with the schemas in
// @frontpage/shared/requests.

import { requireId } from '../../lib/validation';

export function parseCategoryId(value: string): string {
    return requireId(value, 'category_not_found', 'Category not found');
}
