// The server's reads from the API: when each answers null and when it throws, that the reader's cookie goes along,
// and that every read has a time limit.

import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { stubApi, type ApiStub } from '../../helpers/api';

// `server-only` refuses to load outside a server build, so a stand-in is put first and the module read after it.
mock.module('server-only', () => ({}));
process.env.API_URL = 'http://api.test';

const { getCategories, getItem, getItems, getCategory, getSession, getSubscriptions } = await import('../../../src/lib/api/server');

const COOKIE = 'session=abc';

const SERVER_ERROR = { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } };

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => api.restore());

// Every fetch answers `body` as it is, and its options are kept.
function answerEveryRead(body: string): RequestInit[] {
    const seen: RequestInit[] = [];

    globalThis.fetch = (async (_url: string, init: RequestInit) => {
        seen.push(init);

        return new Response(body, { status: 200 });
    }) as unknown as typeof fetch;

    return seen;
}

describe('getSession', () => {
    test('asks nothing without a cookie', async () => {
        expect(await getSession('')).toBeNull();
        expect(api.requests).toHaveLength(0);
    });

    test("null when signed out, else the session, asked with the reader's cookie", async () => {
        api.answer('GET', '/api/auth/get-session', { status: 401 }, { body: { user: { id: 'u1' } } });

        expect(await getSession(COOKIE)).toBeNull();
        expect(await getSession(COOKIE)).toEqual({ user: { id: 'u1' } } as never);
        expect(api.requests.map((request) => request.cookie)).toEqual([COOKIE, COOKIE]);
    });

    test("leaves renewing the session to the browser, which is the only one that can keep the new cookie", async () => {
        api.answer('GET', '/api/auth/get-session', { body: null });

        await getSession(COOKIE);
        expect(api.queries).toEqual(['disableRefresh=true']);
    });

    test("throws when the API can't say", async () => {
        api.answer('GET', '/api/auth/get-session', SERVER_ERROR, { networkError: true });

        await expect(getSession(COOKIE)).rejects.toThrow('Session check failed with status 500');
        await expect(getSession(COOKIE)).rejects.toThrow();
    });
});

describe.each([
    ['getCategories', getCategories, '/api/categories'],
    ['getSubscriptions', getSubscriptions, '/api/subscriptions'],
] as const)('%s', (_name, read, path) => {
    test('asks nothing without a cookie', async () => {
        expect(await read('')).toBeNull();
        expect(api.requests).toHaveLength(0);
    });

    test("answers the list, asked with the reader's cookie", async () => {
        api.answer('GET', path, { body: { list: [] } });

        expect(await read(COOKIE)).toEqual({ list: [] } as never);
        expect(api.requests.at(-1)?.cookie).toBe(COOKIE);
    });

    test('null on an error answer, no answer or a body that is not JSON', async () => {
        api.answer('GET', path, SERVER_ERROR, { networkError: true });

        expect(await read(COOKIE)).toBeNull();
        expect(await read(COOKIE)).toBeNull();

        answerEveryRead('not json');
        expect(await read(COOKIE)).toBeNull();
    });
});

describe('getCategory', () => {
    test("the category, or null when it isn't the reader's or nobody is signed in", async () => {
        api.answer('GET', '/api/categories/design', { body: { category: { id: 'design' } } }, { status: 404 }, { status: 401 });

        expect(await getCategory(COOKIE, 'design')).toEqual({ id: 'design' } as never);
        expect(await getCategory(COOKIE, 'design')).toBeNull();
        expect(await getCategory(COOKIE, 'design')).toBeNull();
    });

    test("throws when the API can't say", async () => {
        api.answer('GET', '/api/categories/design', SERVER_ERROR);

        await expect(getCategory(COOKIE, 'design')).rejects.toThrow('Category check failed with status 500');
    });

    test('keeps an id from the URL to one path segment', async () => {
        api.answer('GET', '/api/categories/a%2Fb', { status: 404 });

        expect(await getCategory(COOKIE, 'a/b')).toBeNull();
        expect(api.requests.at(-1)?.path).toBe('/api/categories/a%2Fb');
    });

    test('asks even without a cookie, and the API answers signed out', async () => {
        api.answer('GET', '/api/categories/design', { status: 401 });

        expect(await getCategory('', 'design')).toBeNull();
        expect(api.requests).toHaveLength(1);
    });
});

test('every read has a time limit', async () => {
    const seen = answerEveryRead('{}');

    await Promise.all([getSession(COOKIE), getCategories(COOKIE), getSubscriptions(COOKIE), getCategory(COOKIE, 'design')]);

    expect(seen).toHaveLength(4);
    expect(seen.every((init) => init.signal instanceof AbortSignal)).toBe(true);
});

describe('getItems', () => {
    test('asks nothing without a cookie', async () => {
        expect(await getItems('', '/api/items')).toBeNull();
        expect(api.requests).toEqual([]);
    });

    test('answers the page, sending the cookie, or null on an error', async () => {
        const page = { items: [], nextCursor: null, asOf: '2026-12-01T00:00:00.000Z', hasPictures: null };

        api.answer('GET', '/api/items', { body: page }, SERVER_ERROR);

        expect(await getItems(COOKIE, '/api/items')).toEqual(page);
        expect(await getItems(COOKIE, '/api/items')).toBeNull();
        expect(api.requests.map((request) => request.cookie)).toEqual([COOKIE, COOKIE]);
    });
});

describe('getItem', () => {
    test('the article with its neighbours, or null on 404 and 401', async () => {
        api.answer('GET', '/api/items/i1', { body: { item: { id: 'i1' }, newer: null, older: null } }, { status: 404 }, { status: 401 });

        expect(await getItem(COOKIE, '/api/items/i1')).toEqual({ item: { id: 'i1' }, newer: null, older: null } as never);
        expect(await getItem(COOKIE, '/api/items/i1')).toBeNull();
        expect(await getItem(COOKIE, '/api/items/i1')).toBeNull();
    });

    test("throws when the API can't say", async () => {
        api.answer('GET', '/api/items/i1', SERVER_ERROR);

        await expect(getItem(COOKIE, '/api/items/i1')).rejects.toThrow('Item read failed with status 500');
    });
});
