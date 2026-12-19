// Only checks that a session cookie exists; the reader pages check it is valid. Staging names its cookie differently
// (AUTH_COOKIE_PREFIX, the API's own setting), so production's never counts there.

import { getSessionCookie } from 'better-auth/cookies';

export function hasSessionCookie(source: Headers | Request): boolean {
    return Boolean(getSessionCookie(source, { cookiePrefix: process.env.AUTH_COOKIE_PREFIX || undefined }));
}
