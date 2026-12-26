// Sign-in failures stay vague on purpose ("email or password"), so the form never reveals which emails have accounts.

import { MAX_NAME_LENGTH } from '@frontpage/shared';
import type { AuthFailure } from './auth-request';
import { failureMessage } from '@/lib/failure-message';
import { INVALID_EMAIL_MESSAGE, PASSWORD_TOO_LONG_MESSAGE, PASSWORD_TOO_SHORT_MESSAGE } from './schemas';

const ACCOUNT_EXISTS_MESSAGE = 'You already have an account with this email. Sign in, or reset your password if it’s slipped your mind.';

const MESSAGES: Record<string, string> = {
    INVALID_EMAIL_OR_PASSWORD: 'That email and password don’t match. Check both and try again.',
    USER_ALREADY_EXISTS: ACCOUNT_EXISTS_MESSAGE,
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: ACCOUNT_EXISTS_MESSAGE,
    INVALID_EMAIL: INVALID_EMAIL_MESSAGE,
    INVALID_NAME: `Enter a name of up to ${MAX_NAME_LENGTH} characters.`,
    PASSWORD_TOO_SHORT: PASSWORD_TOO_SHORT_MESSAGE,
    PASSWORD_TOO_LONG: PASSWORD_TOO_LONG_MESSAGE,
    INVALID_PASSWORD: 'That’s not your current password. Try again.',
    INVALID_TOKEN: 'This reset link has expired or was already used. Get a new one.',
    EMAIL_NOT_VERIFIED: 'Almost there: confirm your email, then sign in.',
    UNAUTHORIZED: 'You’ve been signed out. Sign back in to change your password.',
    INVALID_OTP: 'That’s not the code we sent. Check the email and try again.',
    OTP_EXPIRED: 'That code has expired. Send a new one.',
    TOO_MANY_ATTEMPTS: 'That’s a few too many wrong codes. Send a new one.',
};

const UNAVAILABLE_MESSAGE = 'Accounts are taking a short break. Try again in a few minutes.';

const TOO_MANY_TRIES = 'That’s a lot of tries in a row.';

const TOO_MANY_REQUESTS_MESSAGE = `${TOO_MANY_TRIES} Take a minute, then try again.`;

export function authErrorMessage(failure: AuthFailure): string {
    if (failure.status === 429) {
        const seconds = failure.retryAfterSeconds;

        if (!seconds)
            return TOO_MANY_REQUESTS_MESSAGE;

        return `${TOO_MANY_TRIES} Try again in ${waitText(seconds)}.`;
    }

    if (failure.status >= 500)
        return UNAVAILABLE_MESSAGE;

    return failureMessage(failure, MESSAGES);
}

function waitText(seconds: number): string {
    if (seconds > 60)
        return `${Math.ceil(seconds / 60)} minutes`;

    return seconds === 1 ? '1 second' : `${seconds} seconds`;
}
