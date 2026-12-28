// Discover's server read: public and without a cookie, with the server's key, and a failed answer thrown so the cache
// never keeps it.

import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { stubApi, type ApiStub } from '../../helpers/api';

mock.module('server-only', () => ({}));

// cacheLife() refuses to run outside a Cache Components build.
const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {} }));
process.env.API_URL = 'http://api.test';

const { readDiscover } = await import('../../../src/features/discover/discover-server');

const KEY = 'k'.repeat(32);

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    delete process.env.GUEST_SERVER_KEY;
    api.restore();
});

describe('readDiscover', () => {
    test('reads the public answer without a cookie, with the server key', async () => {
        const keys: (string | null)[] = [];
        const stubbed = globalThis.fetch;

        globalThis.fetch = ((input: string, init?: RequestInit) => {
            keys.push(new Headers(init?.headers).get('x-guest-server-key'));

            return stubbed(input, init);
        }) as typeof fetch;
        process.env.GUEST_SERVER_KEY = KEY;
        api.answer('GET', '/api/guest/discover', { body: { categories: [] } });

        expect(await readDiscover()).toEqual({ categories: [], readAt: expect.any(Number) });
        expect(api.requests).toEqual([{ method: 'GET', path: '/api/guest/discover', body: undefined, cookie: null }]);
        expect(keys).toEqual([KEY]);
    });

    test('throws on a failed answer', async () => {
        api.answer('GET', '/api/guest/discover', { status: 500 });

        await expect(readDiscover()).rejects.toThrow('500');
    });
});
