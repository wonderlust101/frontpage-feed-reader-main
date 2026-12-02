// What the reader sees when a category request fails. The connection lines repeat the auth copy on purpose: a feature
// never imports another feature's internals.

import { MAX_CATEGORIES, MAX_CATEGORY_NAME_LENGTH } from '@frontpage/shared';
import type { RequestFailure } from '@/lib/api-request';

const MESSAGES: Partial<Record<string, string>> = {
    category_name_taken: 'You already have a category with this name.',
    category_limit_reached: `You have ${MAX_CATEGORIES} categories, the most you can have.`,
    category_exists: "This category can't be brought back any more.",
    category_not_found: 'This category was deleted, maybe in another tab.',
    bad_request: `Give it a name of 1 to ${MAX_CATEGORY_NAME_LENGTH} characters, with no hidden characters.`,
};

const OFFLINE_MESSAGE = "You're offline. Check your connection and try again.";

const UNREACHABLE_MESSAGE = "Can't reach Frontpage right now. Try again in a few minutes.";

const FALLBACK_MESSAGE = 'Something went wrong on our end. Try again in a moment.';

// Only these are about the name the reader typed; anything else (the server, the connection, the limit) is not
// theirs to fix in the field.
const NAME_CODES = new Set(['category_name_taken', 'bad_request']);

export function isNameProblem(failure: RequestFailure): boolean {
    return failure.code !== undefined && NAME_CODES.has(failure.code);
}

// A request with no answer only blames the connection when the browser says it is offline.
export function categoryErrorMessage(failure: RequestFailure): string {
    if (failure.status === 0)
        return failure.offline ? OFFLINE_MESSAGE : UNREACHABLE_MESSAGE;

    return (failure.code && MESSAGES[failure.code]) || FALLBACK_MESSAGE;
}
