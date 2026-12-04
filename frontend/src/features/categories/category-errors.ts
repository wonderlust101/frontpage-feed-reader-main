// What the reader sees when a category request fails. The connection lines repeat the auth copy on purpose: a feature
// never imports another feature's internals.

import { MAX_CATEGORIES, MAX_CATEGORY_NAME_LENGTH } from '@frontpage/shared';
import type { RequestFailure } from '@/lib/api/browser';

const MESSAGES: Partial<Record<string, string>> = {
    category_name_taken: 'You already have a category called that.',
    category_limit_reached: `${MAX_CATEGORIES} categories is the limit. Delete one to make room.`,
    category_exists: "Sorry, this category can't be brought back.",
    category_not_found: 'Looks like this category was deleted in another tab.',
    bad_request: `That name won't work. Try one up to ${MAX_CATEGORY_NAME_LENGTH} characters long.`,
};

const OFFLINE_MESSAGE = "You're offline. Reconnect, then try again.";

const UNREACHABLE_MESSAGE = "Frontpage isn't answering right now. Try again in a few minutes.";

const FALLBACK_MESSAGE = "That's a hiccup on our side. Try again in a moment.";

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
