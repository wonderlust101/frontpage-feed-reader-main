// The one next/headers mock for the test run (Bun's mock.module lasts the whole run): headers() answers the cookie a
// test sets in request.cookie, which it resets in its own afterEach; cookies() reads the same. The rest stays real.

import { mock } from 'bun:test';
// shortcut: a private Next path that a Next upgrade can move or drop (the import then fails); swap in a small cookie
// parser or the public `@edge-runtime/cookies` package when it does.
import { RequestCookies } from 'next/dist/compiled/@edge-runtime/cookies';

const real = await import('next/headers');

export const request = { cookie: '' };

mock.module('next/headers', () => ({
    ...real,
    headers: async () => new Headers(request.cookie ? { cookie: request.cookie } : {}),
    // Not NextRequest's: under happy-dom it drops the cookie header.
    cookies: async () => new RequestCookies(new Headers(request.cookie ? { cookie: request.cookie } : {})),
}));
