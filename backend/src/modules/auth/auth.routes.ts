import { Router } from 'express';
import { toNodeHandler } from 'better-auth/node';
import type { Auth } from './auth.service';

// Better Auth matches on the full URL, so the route keeps the whole path and app.ts mounts this router without a prefix (a prefix would be stripped).
export function authRouter(auth: Auth): Router {
    const router = Router();

    router.all('/api/auth/*splat', toNodeHandler(auth));

    return router;
}
