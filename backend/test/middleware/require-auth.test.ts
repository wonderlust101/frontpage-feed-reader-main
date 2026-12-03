// requireAuth with a stand-in for Better Auth: no session → 401, a session → stored for the controllers. currentUser
// without requireAuth is a bug (plain Error). The real sign-in flow is covered by the route tests.

import { describe, expect, test } from 'bun:test';
import type { NextFunction, Request, Response } from 'express';
import { createRequireAuth, currentUser } from '../../src/middleware/require-auth';
import type { Auth } from '../../src/modules/auth/auth.service';
import { UnauthorizedError } from '../../src/errors';

// Better Auth's getSession answering `session` for every request.
function authAnswering(session: unknown): Auth {
    return { api: { getSession: async () => session } } as unknown as Auth;
}

describe('requireAuth', () => {
    test('throws unauthorized and never calls next when there is no session', async () => {
        let nextCalls = 0;

        await expect(
            Promise.resolve(createRequireAuth(authAnswering(null))({ headers: {} } as Request, { locals: {} } as Response, () => nextCalls++)),
        ).rejects.toBeInstanceOf(UnauthorizedError);
        expect(nextCalls).toBe(0);
    });

    test('stores the session in res.locals.auth and calls next once', async () => {
        const session = { user: { id: 'u1' }, session: { id: 's1' } };
        const res = { locals: {} } as Response;
        let nextCalls = 0;

        await createRequireAuth(authAnswering(session))({ headers: {} } as Request, res, (() => nextCalls++) as NextFunction);

        expect(nextCalls).toBe(1);
        expect(res.locals.auth).toBe(session as never);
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
