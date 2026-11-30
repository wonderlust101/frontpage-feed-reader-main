// What the reader sees when a category request fails. The connection lines repeat the auth copy on purpose: a feature
// never imports another feature's internals.

import { MAX_CATEGORIES, MAX_CATEGORY_NAME_LENGTH } from '@frontpage/shared';
import type { RequestFailure } from './categories-client';

const MESSAGES: Partial<Record<string, string>> = {
    category_name_taken: 'You already have a category with this name.',
    category_limit_reached: `You have ${MAX_CATEGORIES} categories, the most you can have.`,
    category_exists: "This category can't be brought back any more.",
    category_not_found: 'This category was deleted, maybe in another tab.',
    bad_request: `Give it a name of up to ${MAX_CATEGORY_NAME_LENGTH} characters.`,
};

const OFFLINE_MESSAGE = "You're offline. Check your connection and try again.";

const UNREACHABLE_MESSAGE = "Can't reach Frontpage right now. Try again in a few minutes.";

const FALLBACK_MESSAGE = 'Something went wrong on our end. Try again in a moment.';

// A request with no answer only blames the connection when the browser says it is offline.
export function categoryErrorMessage(failure: RequestFailure): string {
    if (failure.status === 0)
        return failure.offline ? OFFLINE_MESSAGE : UNREACHABLE_MESSAGE;

    return (failure.code && MESSAGES[failure.code]) || FALLBACK_MESSAGE;
}
