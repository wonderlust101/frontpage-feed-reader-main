import { Router, type RequestHandler } from 'express';
import { toNodeHandler } from 'better-auth/node';
import { perUserRateLimit } from '../../middleware/rate-limit';
import { requireShownReader } from '../../middleware/require-auth';
import type { Auth } from './auth.service';

/**
 * The router for /api/auth/*: every request goes to Better Auth, which writes the response itself.
 *
 * @remarks Better Auth matches on the full URL, so the route keeps the whole path and createApp mounts this router
 * without a prefix (a prefix would be stripped). Changing the name or the password, and deleting the account, first check
 * that the page shows the reader who is signed in ({@link requireShownReader}). The last two also share a limit of 10
 * tries at the password in 5 minutes per reader, so someone at an open session can't guess it. Better Auth's own limits
 * count by address: a second address would start over, and another site could use up a reader's tries.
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

    router.post('/api/auth/update-user', requireAuth, requireShownReader);
    router.post('/api/auth/change-password', requireAuth, requireShownReader, passwordTryRateLimit);
    router.post('/api/auth/delete-user', requireAuth, requireShownReader, passwordTryRateLimit);
    router.all('/api/auth/*splat', toNodeHandler(auth));

    return router;
}
