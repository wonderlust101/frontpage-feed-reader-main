// Only checks that a session cookie exists; the reader pages check it is valid. Staging names its cookie differently
// (AUTH_COOKIE_PREFIX, the API's own setting), so production's never counts there.

import { pageKeyCookie } from '@frontpage/shared';
import { getSessionCookie, parseCookies } from 'better-auth/cookies';

export function hasSessionCookie(source: Headers | Request): boolean {
    return Boolean(getSessionCookie(source, { cookiePrefix: process.env.AUTH_COOKIE_PREFIX || undefined }));
}

// For a page that only says who is there: with no page key the reader has signed out, offline. The reader's own pages go by
// the session cookie alone, so that such a visit still passes through /signed-out, which ends the session.
export function hasSignInCookies(headers: Headers): boolean {
    return hasSessionCookie(headers) && Boolean(parseCookies(headers.get('cookie') ?? '').get(pageKeyCookie(process.env.AUTH_COOKIE_PREFIX)));
}
