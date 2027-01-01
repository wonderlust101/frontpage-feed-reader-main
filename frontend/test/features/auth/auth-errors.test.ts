// authErrorMessage: known codes map to their sentence; status decides offline, rate-limit and server-down messages.

import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import { authErrorMessage } from '../../../src/features/auth/auth-errors';

describe('authErrorMessage', () => {
    test('keeps sign-in failures vague', () => {
        expect(authErrorMessage({ code: 'INVALID_EMAIL_OR_PASSWORD', status: 401 })).toBe('That email and password don’t match. Check both and try again.');
    });

    test.each([
        ['USER_ALREADY_EXISTS', 'already have an account'],
        ['USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL', 'already have an account'],
        ['INVALID_EMAIL', 'name@example.com'],
        ['PASSWORD_TOO_SHORT', `at least ${MIN_PASSWORD_LENGTH}`],
        ['PASSWORD_TOO_LONG', `at most ${MAX_PASSWORD_LENGTH}`],
        ['INVALID_NAME', 'a name of up to 100 characters'],
        ['INVALID_PASSWORD', 'current password'],
        ['CREDENTIAL_ACCOUNT_NOT_FOUND', 'no password yet'],
        ['INVALID_TOKEN', 'reset link'],
        ['EMAIL_NOT_VERIFIED', 'confirm your email'],
        ['INVALID_OTP', 'not the code we sent'],
        ['OTP_EXPIRED', 'expired'],
        ['TOO_MANY_ATTEMPTS', 'one wrong code too many'],
    ])('maps %s', (code, expected) => {
        expect(authErrorMessage({ code, status: 400 })).toContain(expected);
    });

    test.each([
        ['EMAIL_IN_USE', 409, 'That email’s already in use. Try another.'],
        ['EMAIL_UNCHANGED', 400, 'That’s already your email.'],
    ])('says %s in full', (code, status, message) => {
        expect(authErrorMessage({ code, status })).toBe(message);
    });

    test('says how long to wait when rate-limited', () => {
        expect(authErrorMessage({ status: 429, retryAfterSeconds: 8 })).toBe('That’s a lot of tries in a row. Try again in 8 seconds.');
        expect(authErrorMessage({ status: 429, retryAfterSeconds: 1 })).toBe('That’s a lot of tries in a row. Try again in 1 second.');
        expect(authErrorMessage({ status: 429, retryAfterSeconds: 287 })).toBe('That’s a lot of tries in a row. Try again in 5 minutes.');
        expect(authErrorMessage({ status: 429, retryAfterSeconds: 61 })).toBe('That’s a lot of tries in a row. Try again in 2 minutes.');
        expect(authErrorMessage({ status: 429 })).toBe('That’s a lot of tries in a row. Take a minute, then try again.');
    });

    test('a long wait after too many sign-ups isn’t about codes', () => {
        expect(authErrorMessage({ code: 'TOO_MANY_SIGN_UPS', status: 429, retryAfterSeconds: 3000 })).toBe('That’s a lot of tries in a row. Try again in 50 minutes.');
    });

    // Only the limits on codes and on sign-ups last longer than the 5 minutes of the one on passwords.
    test.each([
        [300, 'That’s a lot of tries in a row. Try again in 5 minutes.'],
        [301, 'You’ve asked for a lot of codes. Try again in 6 minutes.'],
        [3600, 'You’ve asked for a lot of codes. Try again in 60 minutes.'],
    ])('a wait of %d seconds says what there was too much of', (retryAfterSeconds, message) => {
        expect(authErrorMessage({ status: 429, retryAfterSeconds })).toBe(message);
    });

    test('reports server and network trouble', () => {
        expect(authErrorMessage({ status: 503 })).toBe('That’s a hiccup on our side. Try again in a moment.');
        expect(authErrorMessage({ status: 500 })).toBe('That’s a hiccup on our side. Try again in a moment.');
        expect(authErrorMessage({ status: 0, offline: true })).toContain('Reconnect');
        expect(authErrorMessage({ status: 0, offline: false })).toBe('Frontpage isn’t answering right now. Try again in a few minutes.');
    });

    test('falls back for unknown codes', () => {
        expect(authErrorMessage({ code: 'SOMETHING_NEW', status: 400 })).toBe('That’s a hiccup on our side. Try again in a moment.');
        expect(authErrorMessage({ status: 404 })).toBe('That’s a hiccup on our side. Try again in a moment.');
    });
});
