import type { RequestHandler, Response } from 'express';
import { fromNodeHeaders } from 'better-auth/node';
import type { Auth } from '../modules/auth/auth.service';
import type { AuthUser } from '../modules/auth/auth.types';
import { UnauthorizedError } from '../errors';

/**
 * Builds the guard for routes that need a signed-in reader. createApp builds it once and hands it to the routers;
 * controllers then read the reader with {@link currentUser}.
 *
 * @param auth - The Better Auth instance that reads sessions.
 * @returns Middleware that loads the session from the request's cookie into `res.locals.auth`, and throws
 * UnauthorizedError `unauthorized` (401) when there is none.
 */
export function createRequireAuth(auth: Auth): RequestHandler {
    return async (req, res, next) => {
        const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });

        if (!session)
            throw new UnauthorizedError('unauthorized', 'Sign in to continue');

        res.locals.auth = session;
        next();
    };
}

/**
 * The signed-in reader that requireAuth stored.
 *
 * @param res - The response whose locals hold the session.
 * @returns The reader.
 * @throws {Error} A plain Error (a logged 500) when the route has no requireAuth: that's a bug, not a 401.
 */
export function currentUser(res: Response): AuthUser {
    const user = res.locals.auth?.user;

    if (!user)
        throw new Error('currentUser() needs requireAuth on this route');

    return user;
}

/**
 * The session this request came with, as stored by requireAuth: the device the reader is on.
 *
 * @param res - The response whose locals hold the session.
 * @returns The session's id (not its token).
 * @throws {Error} A plain Error (a logged 500) when the route has no requireAuth: that's a bug, not a 401.
 */
export function currentSessionId(res: Response): string {
    const id = res.locals.auth?.session.id;

    if (!id)
        throw new Error('currentSessionId() needs requireAuth on this route');

    return id;
}
