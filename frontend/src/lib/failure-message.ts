// The lines every request failure shares: no answer at all, and a code the feature has no line of its own for.

const OFFLINE_MESSAGE = 'You’re offline. Reconnect, then try again.';

const UNREACHABLE_MESSAGE = 'Frontpage isn’t answering right now. Try again in a few minutes.';

const FALLBACK_MESSAGE = 'That’s a hiccup on our side. Try again in a moment.';

interface Failure {
    status: number;
    code?: string;
    offline?: boolean;
}

// A request with no answer only blames the connection when the browser says it is offline; `messages` is the
// feature's own line for each code it knows, `fallback` its line for the rest.
export function failureMessage(failure: Failure, messages: Partial<Record<string, string>>, fallback = FALLBACK_MESSAGE): string {
    if (failure.status === 0)
        return failure.offline ? OFFLINE_MESSAGE : UNREACHABLE_MESSAGE;

    return (failure.code && messages[failure.code]) || fallback;
}
