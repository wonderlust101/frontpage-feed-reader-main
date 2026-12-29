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
 * @returns Middleware that loads the session from the request's cookie into `res.locals.auth`, tells the browser to keep
 * no copy of the answer (it is one reader's), passes on a renewed cookie, and throws
 * UnauthorizedError `unauthorized` (401) when there is none, or when the request names another reader (`?reader=`).
 */
export function createRequireAuth(auth: Auth): RequestHandler {
    return async (req, res, next) => {
        res.set('Cache-Control', 'no-store');

        const { headers, response: session } = await auth.api.getSession({
            headers: fromNodeHeaders(req.headers),
            // A session renews itself once a day, with a new cookie. The site's own server asks too (it sends no Origin) but
            // can't pass a cookie on: it must not use up the day's renewal.
            query: { disableRefresh: !req.get('Origin') },
            returnHeaders: true,
        });

        if (!session)
            throw new UnauthorizedError('unauthorized', 'Sign in to continue');

        for (const cookie of headers.getSetCookie())
            res.append('Set-Cookie', cookie);

        // A page left open while somebody else signed in, in another tab, sends their session: it must not change their lists.
        if (req.query.reader !== undefined && req.query.reader !== session.user.id)
            throw new UnauthorizedError('unauthorized', 'Someone else is signed in now');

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

/**
 * Refuses a request that doesn't name the reader its page shows. requireAuth refuses a wrong name; the account and its
 * devices must have one, since a mistake there changes, or signs out, the wrong reader for good. Goes after requireAuth.
 *
 * @remarks Not a security check: whoever holds the session can name its reader. It keeps an honest page from a mistake.
 * @param req - Its `?reader=` is the id of the reader the page shows.
 * @param res - The response that requireAuth stored the session on.
 * @param next - Called when they are the same reader.
 * @throws {UnauthorizedError} `unauthorized` (401) when none is named, or another one: the site then loads the page afresh.
 */
export function requireShownReader(...[req, res, next]: Parameters<RequestHandler>): void {
    if (req.query.reader !== currentUser(res).id)
        throw new UnauthorizedError('unauthorized', 'Someone else is signed in now');

    next();
}
