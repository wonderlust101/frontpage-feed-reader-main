// Discover's feeds in the browser: public reads, without the reader's cookie, kept 5 minutes, and failing at once offline.

import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, setSystemTime, test } from 'bun:test';
import { catalogueQuery, catalogueWeekQuery } from '../../../src/features/discover/catalogue-query';

const originalFetch = globalThis.fetch;

let asked: { url: string; credentials?: RequestCredentials }[];

beforeEach(() => {
    asked = [];
    globalThis.fetch = (async (input: string, init?: RequestInit) => {
        asked.push({ url: input.slice(input.indexOf('/api/')), credentials: init?.credentials });

        return Response.json({ feeds: [] });
    }) as unknown as typeof fetch;
});

afterEach(() => {
    globalThis.fetch = originalFetch;
    setSystemTime();
});

describe('catalogueQuery', () => {
    test('reads the public feeds without a cookie, once in 5 minutes', async () => {
        const client = new QueryClient();

        setSystemTime(new Date('2026-12-27T10:00:00.000Z'));
        await client.fetchQuery(catalogueQuery);
        setSystemTime(new Date('2026-12-27T10:04:59.000Z'));
        await client.fetchQuery(catalogueQuery);
        expect(asked).toEqual([{ url: '/api/guest/feeds', credentials: 'omit' }]);

        setSystemTime(new Date('2026-12-27T10:05:01.000Z'));
        await client.fetchQuery(catalogueQuery);
        expect(asked).toHaveLength(2);
        client.clear();
    });

    test('offline it fails at once instead of waiting', () => {
        expect([catalogueQuery.networkMode, catalogueWeekQuery.networkMode]).toEqual(['always', 'always']);
    });
});

describe('catalogueWeekQuery', () => {
    test('asks for the last 7 days to the minute, so reads share an address', async () => {
        const client = new QueryClient();

        setSystemTime(new Date('2026-12-27T10:00:42.500Z'));
        await client.fetchQuery(catalogueWeekQuery);

        expect(asked).toEqual([{ url: '/api/guest/items/counts?since=2026-12-20T10:00:00.000Z', credentials: 'omit' }]);
        client.clear();
    });
});
