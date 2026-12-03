import { requireId } from '../../lib/validation';

/**
 * Checks a subscription id from the URL. Request bodies are checked with the schemas in `@frontpage/shared/requests`;
 * the feed URL is checked by parseFeedUrl in the service.
 *
 * @param value - The id as the URL has it.
 * @returns The id, lowercased.
 * @throws {NotFoundError} `subscription_not_found` (404) when it isn't a UUID, like another reader's id.
 */
export function parseSubscriptionId(value: string): string {
    return requireId(value, 'subscription_not_found', 'Subscription not found');
}
