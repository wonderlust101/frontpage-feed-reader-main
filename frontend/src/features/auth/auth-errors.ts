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
    EMAIL_IN_USE: 'That email’s already in use. Try another.',
    EMAIL_UNCHANGED: 'That’s already your email.',
    INVALID_NAME: `Enter a name of up to ${MAX_NAME_LENGTH} characters.`,
    PASSWORD_TOO_SHORT: PASSWORD_TOO_SHORT_MESSAGE,
    PASSWORD_TOO_LONG: PASSWORD_TOO_LONG_MESSAGE,
    INVALID_PASSWORD: 'That’s not your current password. Try again.',
    // Confirmed in a browser that didn't sign up, and left before choosing one.
    CREDENTIAL_ACCOUNT_NOT_FOUND: 'This account has no password yet. A reset link lets you choose one.',
    INVALID_TOKEN: 'This reset link has expired or was already used. Get a new one.',
    EMAIL_NOT_VERIFIED: 'Almost there: confirm your email, then sign in.',
    INVALID_OTP: 'That’s not the code we sent. Check the email and try again.',
    OTP_EXPIRED: 'That code has expired. Get a new one.',
    TOO_MANY_ATTEMPTS: 'That’s one wrong code too many. Get a new one.',
};

// The answers about the code itself, said under its box.
export const CODE_ERRORS = ['INVALID_OTP', 'OTP_EXPIRED', 'TOO_MANY_ATTEMPTS'];

// Those after which the server has deleted the code. It would call even the right one wrong from then on, so a form stops
// asking and keeps this answer until a new code is sent.
export const USED_UP_ERRORS = ['OTP_EXPIRED', 'TOO_MANY_ATTEMPTS'];

const TOO_MANY_TRIES = 'That’s a lot of tries in a row.';

const TOO_MANY_CODES = 'You’ve asked for a lot of codes.';

// shortcut: only the limits of an hour make anyone wait longer than this: on emailed codes, whose last 5 minutes still say
// "tries", and on sign-ups, which has a code of its own. So does any other long limit from now on.
const LONGEST_WAIT_FOR_TRIES_SECONDS = 5 * 60;

const TOO_MANY_REQUESTS_MESSAGE = `${TOO_MANY_TRIES} Take a minute, then try again.`;

export function authErrorMessage(failure: AuthFailure): string {
    if (failure.status === 429) {
        const seconds = failure.retryAfterSeconds;

        if (!seconds)
            return TOO_MANY_REQUESTS_MESSAGE;

        const isAboutCodes = seconds > LONGEST_WAIT_FOR_TRIES_SECONDS && failure.code !== 'TOO_MANY_SIGN_UPS';

        return `${isAboutCodes ? TOO_MANY_CODES : TOO_MANY_TRIES} Try again in ${waitText(seconds)}.`;
    }

    return failureMessage(failure, MESSAGES);
}

function waitText(seconds: number): string {
    if (seconds > 60)
        return `${Math.ceil(seconds / 60)} minutes`;

    return seconds === 1 ? '1 second' : `${seconds} seconds`;
}
