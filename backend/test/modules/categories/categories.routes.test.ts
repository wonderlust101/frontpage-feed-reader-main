// /api/categories over HTTP: signed out, every route answers 401 before reading the body or the id; signed in, each
// answers with its status and body shape. What the service does is in categories.service.test.ts.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import type { RequestHandler } from 'express';
import type { CategoryListResponse, CategoryResponse, DeleteCategoriesResponse, RestoreCategoriesResponse } from '@frontpage/shared';
import { categoriesRouter } from '../../../src/modules/categories/categories.routes';
import { signUp, startTestApp, type ApiClient, type TestApp } from '../../helpers/test-app';
import { SAMPLE_UUID } from '../../helpers/factories';

// Stands in for requireAuth where only the router's own layers matter.
const passThrough: RequestHandler = (_req, _res, next) => next();

const UNAUTHORIZED = { error: { code: 'unauthorized', message: 'Sign in to continue', retryable: false } };

let server: TestApp;

beforeAll(async () => {
    server = await startTestApp();
});

afterAll(async () => {
    await server.close();
});

// Sends `method` to /api/categories + `path` with an optional JSON body, signed out.
function send(method: string, path: string, body?: unknown) {
    return fetch(`${server.url}/api/categories${path}`, {
        method,
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
}

describe('/api/categories signed out', () => {
    test.each([
        ['GET', '', undefined],
        ['GET', `/${SAMPLE_UUID}`, undefined],
        ['POST', '', { name: 'Design' }],
        ['PATCH', `/${SAMPLE_UUID}`, { name: 'Design' }],
        ['PUT', '/order', { ids: [SAMPLE_UUID] }],
        ['POST', '/delete', { ids: [SAMPLE_UUID] }],
        ['POST', '/restore', { deleted: [{ category: { id: SAMPLE_UUID, name: 'Design', color: null, position: 0 }, feedIds: [] }] }],
    ])('%s %s → 401 unauthorized', async (method, path, body) => {
        const res = await send(method, path, body);

        expect(res.status).toBe(401);
        expect(await res.json()).toEqual(UNAUTHORIZED);
    });

    test('auth runs before validation: a bad body or id is still 401, not 400 or 404', async () => {
        expect((await send('POST', '', ['not', 'an', 'object'])).status).toBe(401);
        expect((await send('GET', '/not-a-uuid')).status).toBe(401);
        expect((await send('PATCH', '/not-a-uuid', {})).status).toBe(401);
        expect((await send('PUT', '/order', { ids: 'nope' })).status).toBe(401);
        expect((await send('POST', '/delete', { ids: 'nope' })).status).toBe(401);
        expect((await send('POST', '/restore', {})).status).toBe(401);
    });
});

// Signs up a new reader with one category; returns the client and the category's id.
async function readerWithCategory(name = 'Design'): Promise<{ reader: ApiClient; categoryId: string }> {
    const reader = await signUp(server.url);
    const res = await reader.send('POST', '/api/categories', { name });

    return { reader, categoryId: ((await res.json()) as CategoryResponse).category.id };
}

describe('/api/categories signed in', () => {
    test('POST / → 201 with the category, last in the list, and a Location the reader can GET', async () => {
        const reader = await signUp(server.url);

        const res = await reader.send('POST', '/api/categories', { name: 'Design', color: 'tangerine' });
        const { category } = (await res.json()) as CategoryResponse;

        expect(res.status).toBe(201);
        expect(category).toMatchObject({ name: 'Design', color: 'tangerine', position: 0, pinPosition: null, layout: null });
        expect(res.headers.get('location')).toBe(`/api/categories/${category.id}`);

        const fetched = await reader.get(res.headers.get('location')!);

        expect(fetched.status).toBe(200);
        expect(((await fetched.json()) as CategoryResponse).category.id).toBe(category.id);
    });

    test('GET / → 200 with the categories and their unread counts', async () => {
        const { reader, categoryId } = await readerWithCategory();

        const res = await reader.get('/api/categories');
        const list = (await res.json()) as CategoryListResponse;

        expect(res.status).toBe(200);
        expect(list.categories).toEqual([expect.objectContaining({ id: categoryId, name: 'Design', unread: 0 })]);
        expect(list).toMatchObject({ uncategorized: null, feeds: [], unreadTotal: 0, itemTotal: 0 });
    });

    test('GET /:id → 200 with the category', async () => {
        const { reader, categoryId } = await readerWithCategory();

        const res = await reader.get(`/api/categories/${categoryId}`);

        expect(res.status).toBe(200);
        expect(((await res.json()) as CategoryResponse).category).toMatchObject({ id: categoryId, name: 'Design' });
    });

    test('GET /:slug → the same category as GET /:id; an uppercase or another reader\'s slug → 404', async () => {
        const { reader, categoryId } = await readerWithCategory('Tech News');
        const stranger = await signUp(server.url);

        const bySlug = await reader.get('/api/categories/tech-news');

        expect(bySlug.status).toBe(200);
        expect(((await bySlug.json()) as CategoryResponse).category).toMatchObject({ id: categoryId, slug: 'tech-news' });
        expect((await reader.get('/api/categories/Tech-News')).status).toBe(404);
        expect(await (await stranger.get('/api/categories/tech-news')).json()).toMatchObject({ error: { code: 'category_not_found' } });
    });

    test('PATCH /:slug → 404: changes take the id only', async () => {
        const { reader } = await readerWithCategory('Tech News');

        expect((await reader.send('PATCH', '/api/categories/tech-news', { name: 'X' })).status).toBe(404);
    });

    test('PATCH /:id → 200 with the new name', async () => {
        const { reader, categoryId } = await readerWithCategory();

        const res = await reader.send('PATCH', `/api/categories/${categoryId}`, { name: 'Frontend' });

        expect(res.status).toBe(200);
        expect(((await res.json()) as CategoryResponse).category).toMatchObject({ id: categoryId, name: 'Frontend' });
    });

    test('PATCH /:id layout → 200, listed, cleared with null; an unknown layout → 400; a stranger → 404', async () => {
        const { reader, categoryId } = await readerWithCategory();
        const patch = (client: ApiClient, layout: unknown) => client.send('PATCH', `/api/categories/${categoryId}`, { layout });
        const listed = async () => ((await (await reader.get('/api/categories')).json()) as CategoryListResponse).categories[0]?.layout;

        const set = await patch(reader, 'media');

        expect(set.status).toBe(200);
        expect(((await set.json()) as CategoryResponse).category.layout).toBe('media');
        expect(await listed()).toBe('media');

        await patch(reader, null);

        expect(await listed()).toBeNull();
        expect((await patch(reader, 'grid')).status).toBe(400);

        const stranger = await patch(await signUp(server.url), 'cards');

        expect(stranger.status).toBe(404);
        expect(await stranger.json()).toMatchObject({ error: { code: 'category_not_found' } });
    });

    test('PUT /order → 204 with no body', async () => {
        const { reader, categoryId } = await readerWithCategory();
        const second = ((await (await reader.send('POST', '/api/categories', { name: 'Frontend' })).json()) as CategoryResponse).category.id;

        const res = await reader.send('PUT', '/api/categories/order', { ids: [second, categoryId] });

        expect(res.status).toBe(204);
        expect(await res.text()).toBe('');
    });

    test('DELETE /:id doesn\'t exist (404 not_found): POST /delete with one id is the one way to delete', async () => {
        const { reader, categoryId } = await readerWithCategory();

        const res = await reader.send('DELETE', `/api/categories/${categoryId}`);

        expect(res.status).toBe(404);
        expect(await res.json()).toMatchObject({ error: { code: 'not_found' } });
        expect((await reader.get(`/api/categories/${categoryId}`)).status).toBe(200);
    });

    test('POST /delete → 200 with an undo, and POST /restore with it → 200 with the category back', async () => {
        const { reader, categoryId } = await readerWithCategory();

        const deleted = await reader.send('POST', '/api/categories/delete', { ids: [categoryId] });
        const { undo } = (await deleted.json()) as DeleteCategoriesResponse;
        const restored = await reader.send('POST', '/api/categories/restore', undo);
        const body = (await restored.json()) as RestoreCategoriesResponse;

        expect(deleted.status).toBe(200);
        expect(restored.status).toBe(200);
        expect(body.categories.map((category) => category.id)).toEqual([categoryId]);
        expect(body.failed).toEqual([]);
    });

    test("another reader's category → 404 category_not_found", async () => {
        const { categoryId } = await readerWithCategory();
        const stranger = await signUp(server.url);

        const res = await stranger.get(`/api/categories/${categoryId}`);

        expect(res.status).toBe(404);
        expect(await res.json()).toMatchObject({ error: { code: 'category_not_found' } });
    });
});

describe('categoriesRouter', () => {
    test('registers every fixed path before /:id, so "order", "delete" or "restore" is never read as a category id', () => {
        const paths = categoriesRouter(server.db, passThrough).stack.flatMap((layer) => (layer.route ? [layer.route.path] : []));

        expect(paths).toEqual(['/', '/', '/order', '/delete', '/restore', '/:id', '/:id']);
    });
});
