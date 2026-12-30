// What the reader sees when a request about their feeds fails.

import { MAX_CATEGORIES, MAX_CUSTOM_TITLE_LENGTH, MAX_SUBSCRIPTIONS } from '@frontpage/shared';
import type { RequestFailure } from '@/lib/api/browser';
import { failureMessage } from '@/lib/failure-message';

const MESSAGES: Partial<Record<string, string>> = {
    not_found: 'Looks like a feed was removed in another tab.',
    subscription_not_found: 'Looks like a feed was removed in another tab.',
    category_not_found: 'Looks like that category was deleted in another tab.',
    subscription_limit_reached: `${MAX_SUBSCRIPTIONS} feeds is the limit. Unsubscribe from one to make room.`,
    category_limit_reached: `${MAX_CATEGORIES} categories is the limit. Delete one to make room.`,
    already_subscribed: 'It’s already back in your feeds.',
    feed_not_found: 'Sorry, that feed doesn’t exist anymore.',
    subscription_exists: 'Sorry, it can’t be brought back.',
    bad_request: `That title won’t work. Try one up to ${MAX_CUSTOM_TITLE_LENGTH} characters long.`,
};

export function subscriptionErrorMessage(failure: RequestFailure): string {
    return failureMessage(failure, MESSAGES);
}
