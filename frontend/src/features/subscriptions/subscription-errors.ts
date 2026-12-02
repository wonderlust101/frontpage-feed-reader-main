// What the reader sees when a request about their feeds fails. The connection lines repeat the categories copy on
// purpose: a feature never imports another feature's internals.

import { MAX_CUSTOM_TITLE_LENGTH, MAX_SUBSCRIPTIONS } from '@frontpage/shared';
import type { RequestFailure } from '@/lib/api-request';

const MESSAGES: Partial<Record<string, string>> = {
    not_found: 'A feed was removed, maybe in another tab.',
    category_not_found: 'That category was deleted, maybe in another tab.',
    subscription_limit_reached: `You follow ${MAX_SUBSCRIPTIONS} feeds, the most you can.`,
    already_subscribed: 'You follow it again already.',
    feed_not_found: "It doesn't exist any more.",
    subscription_exists: "It can't be brought back any more.",
    bad_request: `Give it a title of up to ${MAX_CUSTOM_TITLE_LENGTH} characters, with no hidden characters.`,
};

const OFFLINE_MESSAGE = "You're offline. Check your connection and try again.";

const UNREACHABLE_MESSAGE = "Can't reach Frontpage right now. Try again in a few minutes.";

const FALLBACK_MESSAGE = 'Something went wrong on our end. Try again in a moment.';

// A request with no answer only blames the connection when the browser says it is offline.
export function subscriptionErrorMessage(failure: RequestFailure): string {
    if (failure.status === 0)
        return failure.offline ? OFFLINE_MESSAGE : UNREACHABLE_MESSAGE;

    return (failure.code && MESSAGES[failure.code]) || FALLBACK_MESSAGE;
}
