// /api/guest over HTTP: public, same answer signed in or out, and its cache and robots headers.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import type { ItemListResponse } from '@frontpage/shared';
import { CATALOGUE } from '@frontpage/shared/catalogue';
import { applyCatalogueSync } from '../../../src/modules/guest/guest.catalogue';
import { feedIdByUrl, newGuestItem } from '../../helpers/guest-seed';
import { SAMPLE_UUID } from '../../helpers/factories';
import { signUp, startTestApp, type TestApp } from '../../helpers/test-app';

let server: TestApp;

beforeAll(async () => {
    server = await startTestApp();
    await applyCatalogueSync(server.db, CATALOGUE);

    const feedId = await feedIdByUrl(server.db, CATALOGUE[0]!.feeds[0]!.feedUrl);

    await newGuestItem(server.db, feedId, new Date(), 1);
});

afterAll(async () => {
    await server.close();
});

const get = (path: string) => fetch(`${server.url}/api/guest/items${path}`);

describe('/api/guest/items', () => {
    test('sends public cache and noindex headers; 404 has noindex but no public cache', async () => {
        const ok = await get('');

        expect(ok.status).toBe(200);
        expect(ok.headers.get('cache-control')).toBe('public, s-maxage=300, stale-while-revalidate=600');
        expect(ok.headers.get('x-robots-tag')).toBe('noindex');

        for (const path of [`?feed=${SAMPLE_UUID}`, '?category=nope', '?limit=0']) {
            const bad = await get(path);

            expect(bad.status).toBeGreaterThanOrEqual(400);
            expect(bad.headers.get('x-robots-tag')).toBe('noindex');
            expect(bad.headers.get('cache-control') ?? '').not.toContain('public');
        }
    });

    test('same answer signed in and signed out', async () => {
        const reader = await signUp(server.url);
        const out = await get('');
        const signedIn = await reader.get('/api/guest/items');
        const outBody = (await out.json()) as ItemListResponse;
        const inBody = (await signedIn.json()) as ItemListResponse;

        expect(signedIn.status).toBe(200);
        expect(outBody.items).toHaveLength(1);
        // asOf is the database's clock, so it may differ between two calls.
        expect({ ...inBody, asOf: 0 }).toEqual({ ...outBody, asOf: 0 });
        expect(out.headers.get('set-cookie')).toBeNull();
        expect(signedIn.headers.get('set-cookie')).toBeNull();
    });
});

// Last in the file: it uses up the per-IP quota of the guest router.
test('a rate-limited reply carries noindex and no public cache', async () => {
    let last = await get('?limit=0');

    for (let i = 0; i < 300 && last.status !== 429; i++)
        last = await get('?limit=0');

    expect(last.status).toBe(429);
    expect(last.headers.get('x-robots-tag')).toBe('noindex');
    expect(last.headers.get('cache-control') ?? '').not.toContain('public');
});
