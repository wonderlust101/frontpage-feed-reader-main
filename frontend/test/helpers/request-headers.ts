// The one next/headers and next/server mock for the test run (Bun's mock.module lasts the whole run): headers() answers the cookie
// and user agent a test sets in `request`, which it resets in its own afterEach; cookies() reads the same. The rest stays real.

import { mock } from 'bun:test';
// shortcut: a private Next path that a Next upgrade can move or drop (the import then fails); swap in a small cookie
// parser or the public `@edge-runtime/cookies` package when it does.
import { RequestCookies } from 'next/dist/compiled/@edge-runtime/cookies';

const real = await import('next/headers');

const realServer = await import('next/server');

export const request = { cookie: '', userAgent: '', connection: async () => {} };

// connection() stays open until released, so a test sees that the page waits for it.
export function holdConnection(): { asked: Promise<void>; release: () => void } {
    const asked = Promise.withResolvers<void>();
    const held = Promise.withResolvers<void>();

    request.connection = () => {
        asked.resolve();

        return held.promise;
    };

    return {
        asked: asked.promise,
        release: () => {
            request.connection = async () => {};
            held.resolve();
        },
    };
}

mock.module('next/headers', () => ({
    ...real,
    headers: async () => new Headers({ ...(request.cookie && { cookie: request.cookie }), ...(request.userAgent && { 'user-agent': request.userAgent }) }),
    // Not NextRequest's: under happy-dom it drops the cookie header.
    cookies: async () => new RequestCookies(new Headers(request.cookie ? { cookie: request.cookie } : {})),
}));

// A test's request is there from the start.
mock.module('next/server', () => ({ ...realServer, connection: () => request.connection() }));
