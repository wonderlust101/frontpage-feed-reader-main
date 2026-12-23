// readCategoryAt: an address finds a category by its slug alone. The API also finds one by its id, but an old id
// address must be not found (D13), and Uncategorized needs no read.

import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { stubApi, type ApiStub } from '../../helpers/api';
import '../../helpers/request-headers';

mock.module('server-only', () => ({}));

const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {} }));
process.env.API_URL = 'http://api.test';

const { readCategoryAt } = await import('../../../src/features/categories/categories-server');

const ID = '5d0e2b1c-7f3a-4e8d-9c6b-2a1f0e9d8c7b';

const CATEGORY = { id: ID, slug: 'tech-news', name: 'Tech News', color: 'sky', position: 0, pinPosition: null, layout: null };

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => api.restore());

describe('readCategoryAt', () => {
    test('finds a category by its slug', async () => {
        api.answer('GET', '/api/categories/tech-news', { body: { category: CATEGORY } });

        expect((await readCategoryAt('tech-news'))?.id).toBe(ID);
    });

    test('an id where the slug goes is no category, though the API found one', async () => {
        api.answer('GET', `/api/categories/${ID}`, { body: { category: CATEGORY } });

        expect(await readCategoryAt(ID)).toBeNull();
    });

    test('Uncategorized is built in, asking the API nothing', async () => {
        expect(await readCategoryAt('uncategorized')).toMatchObject({ id: 'uncategorized', slug: 'uncategorized', name: 'Uncategorized' });
        expect(api.requests).toEqual([]);
    });
});
