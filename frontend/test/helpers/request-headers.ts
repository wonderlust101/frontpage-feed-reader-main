// The one next/headers mock for the test run (Bun's mock.module lasts the whole run): headers() answers the cookie a
// test sets in request.cookie, which it resets in its own afterEach. The rest of the module stays real.

import { mock } from 'bun:test';

const real = await import('next/headers');

export const request = { cookie: '' };

mock.module('next/headers', () => ({
    ...real,
    headers: async () => new Headers(request.cookie ? { cookie: request.cookie } : {}),
}));
