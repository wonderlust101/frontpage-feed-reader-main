// What the reader sees when a request about their feeds fails. The connection lines repeat the categories copy on
// purpose: a feature never imports another feature's internals.

import { MAX_CUSTOM_TITLE_LENGTH, MAX_SUBSCRIPTIONS } from '@frontpage/shared';
import type { RequestFailure } from '@/lib/api/browser';

const MESSAGES: Partial<Record<string, string>> = {
    not_found: 'Looks like a feed was removed in another tab.',
    category_not_found: 'Looks like that category was deleted in another tab.',
    subscription_limit_reached: `${MAX_SUBSCRIPTIONS} feeds is the limit. Unfollow one to make room.`,
    already_subscribed: "It's already back in your feeds.",
    feed_not_found: "Sorry, that feed doesn't exist any more.",
    subscription_exists: "Sorry, it can't be brought back.",
    bad_request: `That title won't work. Try one up to ${MAX_CUSTOM_TITLE_LENGTH} characters long.`,
};

const OFFLINE_MESSAGE = "You're offline. Reconnect, then try again.";

const UNREACHABLE_MESSAGE = "Frontpage isn't answering right now. Try again in a few minutes.";

const FALLBACK_MESSAGE = "That's a hiccup on our side. Try again in a moment.";

// A request with no answer only blames the connection when the browser says it is offline.
export function subscriptionErrorMessage(failure: RequestFailure): string {
    if (failure.status === 0)
        return failure.offline ? OFFLINE_MESSAGE : UNREACHABLE_MESSAGE;

    return (failure.code && MESSAGES[failure.code]) || FALLBACK_MESSAGE;
}
