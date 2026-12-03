// Guards routes that need a signed-in user. createApp builds `requireAuth` once with createRequireAuth(auth) and hands it
// to the routers; controllers then read the user with `currentUser(res)`.

import type { RequestHandler, Response } from 'express';
import { fromNodeHeaders } from 'better-auth/node';
import type { Auth } from '../modules/auth/auth.service';
import type { AuthUser } from '../modules/auth/auth.types';
import { UnauthorizedError } from '../errors';

// Loads the session from the request's cookie into res.locals.auth; throws `unauthorized` (401) when there is none.
export function createRequireAuth(auth: Auth): RequestHandler {
    return async (req, res, next) => {
        const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });

        if (!session)
            throw new UnauthorizedError('unauthorized', 'Sign in to continue');

        res.locals.auth = session;
        next();
    };
}

// The signed-in user that requireAuth stored. Throws a plain Error (a logged 500) if the route forgot requireAuth: that's a bug, not a 401.
export function currentUser(res: Response): AuthUser {
    const user = res.locals.auth?.user;

    if (!user)
        throw new Error('currentUser() needs requireAuth on this route');

    return user;
}
