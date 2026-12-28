import { Router, type RequestHandler } from 'express';
import { toNodeHandler } from 'better-auth/node';
import { NotFoundError } from '../../errors';
import { perUserRateLimit } from '../../middleware/rate-limit';
import { requireShownReader } from '../../middleware/require-auth';
import type { Auth } from './auth.service';

/**
 * The router for /api/auth/*: every request goes to Better Auth, which writes the response itself.
 *
 * @remarks Better Auth matches on the full URL, so the route keeps the whole path and createApp mounts this router
 * without a prefix (a prefix would be stripped). Changing the name, the password or the email, and deleting the account,
 * first check that the page shows the reader who is signed in ({@link requireShownReader}). The three that take the
 * password also share a limit of 10 tries at it in 5 minutes per reader, so none of them can be used to guess it. A reader
 * also gets 5 codes an hour, so nobody can flood an inbox or keep guessing with fresh codes. Better Auth's own limits
 * count by address: a second address would start over, and another site could use up a reader's tries. These checks
 * match the address as sent, so one that Better Auth would read differently never reaches it ({@link requireSameAddress}).
 * @param auth - The Better Auth instance.
 * @param requireAuth - The sign-in guard.
 * @returns The router.
 */
export function authRouter(auth: Auth, requireAuth: RequestHandler): Router {
    const router = Router();
    const passwordTryRateLimit = perUserRateLimit({
        limit: 10,
        windowMs: 5 * 60 * 1000,
        message: 'Too many tries at the current password. Try again in a few minutes.',
    });
    const codeRateLimit = perUserRateLimit({
        limit: 5,
        windowMs: 60 * 60 * 1000,
        message: 'Too many codes. Try again later.',
        // A refusal sent no code.
        isFree: (res) => res.statusCode !== 200,
    });

    router.post('/api/auth/update-user', requireAuth, requireShownReader);
    router.post('/api/auth/change-password', requireAuth, requireShownReader, passwordTryRateLimit);
    router.post('/api/auth/delete-user', requireAuth, requireShownReader, passwordTryRateLimit);
    router.post('/api/auth/email-otp/request-email-change', requireAuth, requireShownReader, passwordTryRateLimit, codeRateLimit);
    router.post('/api/auth/email-otp/change-email', requireAuth, requireShownReader);
    router.all('/api/auth/*splat', requireSameAddress, toNodeHandler(auth));

    return router;
}

/**
 * Refuses an address that Better Auth would read differently from the router. It tidies one first
 * (`/api/auth/./delete-user` becomes `/api/auth/delete-user`), so a disguised address would miss the sign-in check and
 * the limit above, and still be run.
 *
 * @remarks Builds the address the way the library does (better-call, adapters/node), from the same headers: a caller
 * writes those too.
 * @param req - The request.
 * @param _res - The response (unused).
 * @param next - Passes it on, or hands the 404 to errorHandler.
 */
function requireSameAddress(...[req, _res, next]: Parameters<RequestHandler>): void {
    // Null for an address that can't be read, which is refused too.
    const read = URL.parse(`${req.headers['x-forwarded-proto'] || 'http'}://${req.headers[':authority'] || req.headers.host}${req.originalUrl}`);

    if (read?.pathname !== req.path) {
        next(new NotFoundError('not_found', 'Not found'));

        return;
    }

    next();
}
