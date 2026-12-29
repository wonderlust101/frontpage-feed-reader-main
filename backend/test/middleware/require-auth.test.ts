// requireAuth with a stand-in for Better Auth: no session → 401, a session → stored for the controllers. currentUser
// without requireAuth is a bug (plain Error). The real sign-in flow is covered by the route tests; the real app with its
// database down is tested here.

import { afterAll, beforeAll, describe, expect, mock, test } from 'bun:test';
import type { ApiErrorResponse, CategoryListResponse } from '@frontpage/shared';
import type { NextFunction, Request, Response } from 'express';
import { createApp } from '../../src/app';
import { createAuth } from '../../src/modules/auth/auth.service';
import { createRequireAuth, currentUser } from '../../src/middleware/require-auth';
import type { Auth } from '../../src/modules/auth/auth.service';
import { UnauthorizedError } from '../../src/errors';
import { recordOutput } from '../helpers/output';
import { signUp, startTestApp } from '../helpers/test-app';
import { createTestDb } from '../helpers/test-db';
import { startTestServer } from '../helpers/test-server';

// Better Auth's getSession answering `session` for every request.
function authAnswering(session: unknown): Auth {
    return { api: { getSession: async () => ({ headers: new Headers(), response: session }) } } as unknown as Auth;
}

// The parts of a request the guard reads.
const REQUEST = { headers: {}, query: {}, get: () => undefined } as unknown as Request;

// The parts of a response the guard uses.
function standInResponse(): Response {
    return { locals: {}, set: () => {} } as unknown as Response;
}

describe('requireAuth', () => {
    test('throws unauthorized and never calls next when there is no session', async () => {
        let nextCalls = 0;

        await expect(
            Promise.resolve(createRequireAuth(authAnswering(null))(REQUEST, standInResponse(), () => nextCalls++)),
        ).rejects.toBeInstanceOf(UnauthorizedError);
        expect(nextCalls).toBe(0);
    });

    test('stores the session in res.locals.auth and calls next once', async () => {
        const session = { user: { id: 'u1' }, session: { id: 's1' } };
        const res = standInResponse();
        let nextCalls = 0;

        await createRequireAuth(authAnswering(session))(REQUEST, res, (() => nextCalls++) as NextFunction);

        expect(nextCalls).toBe(1);
        expect(res.locals.auth).toBe(session as never);
    });
});

// Two people share a browser. One's tab is still open when the other signs in: its requests come with the new session.
describe('a request that names another reader', () => {
    let server: Awaited<ReturnType<typeof startTestApp>>;

    beforeAll(async () => {
        server = await startTestApp();
    });

    afterAll(() => server.close());

    test.each(['/api/categories', '/api/subscriptions', '/api/items', '/api/items/counts', '/api/preferences', '/api/devices'])('GET %s → 401 for the page of another reader, 200 for one\'s own', async (path) => {
        const bob = await signUp(server.url);
        const ada = await signUp(server.url);

        expect((await bob.get(`${path}?reader=${ada.userId}`)).status).toBe(401);
        expect((await bob.get(`${path}?reader=${bob.userId}`)).status).toBe(200);
    });

    test('a write changes nothing', async () => {
        const bob = await signUp(server.url);
        const ada = await signUp(server.url);
        const names = async () => ((await (await bob.get('/api/categories')).json()) as CategoryListResponse).categories.map((category) => category.name);
        const create = (reader: string) => bob.send('POST', `/api/categories?reader=${reader}`, { name: 'From the old tab' });

        for (const reader of [ada.userId, '', `${bob.userId}&reader=${ada.userId}`]) {
            const res = await create(reader);

            expect([res.status, ((await res.json()) as ApiErrorResponse).error.code]).toEqual([401, 'unauthorized']);
        }

        expect(await names()).toEqual([]);
        expect((await create(bob.userId)).status).toBe(201);
        expect(await names()).toEqual(['From the old tab']);
    });

    // The site's own server asks with the cookie of the request it is drawing, so it is never a page left open.
    test('a request that names nobody passes', async () => {
        expect((await (await signUp(server.url)).get('/api/categories')).status).toBe(200);
    });
});

describe('requireAuth with the database down', () => {
    test('a signed-in request with the database down answers internal_error JSON', async () => {
        const email = 'reader-secret@example.com';
        const testDb = await createTestDb();
        const server = await startTestServer(createApp({ db: testDb.db, auth: createAuth(testDb.db, async () => {}) }));

        try {
            const reader = await signUp(server.url, email);
            const output = recordOutput();
            const logged = () => output.logged.join('\n');

            await testDb.close();

            const res = await reader.get('/api/categories');

            expect(res.status).toBe(500);
            expect(res.headers.get('content-type')).toContain('application/json');
            expect(await res.json()).toMatchObject({ error: { code: 'internal_error' } });
            expect(output.printed).toEqual([]);
            expect(logged()).not.toContain(email);
            // The session query's values hold the reader's session token.
            expect(logged()).not.toContain('Failed query');
            expect(logged()).toContain('caused by: DrizzleQueryError (query and values hidden)');
        } finally {
            mock.restore();
            await server.close();
        }
    });
});

describe('currentUser', () => {
    test('returns the user requireAuth stored', () => {
        const user = { id: 'u1', email: 'a@example.com' };
        const res = { locals: { auth: { user } } } as unknown as Response;

        expect(currentUser(res)).toBe(user as never);
    });

    test('throws a plain error (not a 401) when requireAuth did not run', () => {
        expect(() => currentUser({ locals: {} } as Response)).toThrow('currentUser() needs requireAuth on this route');
        expect(() => currentUser({ locals: {} } as Response)).not.toThrow(UnauthorizedError);
    });
});
