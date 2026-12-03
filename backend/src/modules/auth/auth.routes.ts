import { Router } from 'express';
import { toNodeHandler } from 'better-auth/node';
import type { Auth } from './auth.service';

/**
 * The router for /api/auth/*: every request goes to Better Auth, which writes the response itself.
 *
 * @remarks Better Auth matches on the full URL, so the route keeps the whole path and createApp mounts this router
 * without a prefix (a prefix would be stripped).
 * @param auth - The Better Auth instance.
 * @returns The router.
 */
export function authRouter(auth: Auth): Router {
    const router = Router();

    router.all('/api/auth/*splat', toNodeHandler(auth));

    return router;
}
