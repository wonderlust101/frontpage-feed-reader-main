// An id in the URL that isn't a UUID is a 404, like another reader's id. Request bodies are checked with the schemas in
// @frontpage/shared/requests; the feed URL itself is checked by parseFeedUrl in the service.

import { requireId } from '../../lib/validation';

export function parseSubscriptionId(value: string): string {
    return requireId(value, 'not_found', 'Subscription not found');
}
