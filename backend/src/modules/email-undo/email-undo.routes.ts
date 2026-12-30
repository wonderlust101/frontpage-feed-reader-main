import { Router } from 'express';
import type { Database } from '../../db';
import { perIpRateLimit } from '../../middleware/rate-limit';
import { undoEmailChangeController } from './email-undo.controller';

/**
 * The router for /api/email-undo: "Wasn't you?" in the email to an account's old address. No sign-in: whoever needs it has
 * been signed out, and the link's token is the proof.
 *
 * @param db - Database the controller uses.
 * @returns The router.
 */
export function emailUndoRouter(db: Database): Router {
    const router = Router();

    router.post('/', perIpRateLimit({ limit: 10, windowMs: 10 * 60 * 1000, message: 'Too many tries. Try again in a few minutes.' }), undoEmailChangeController(db));

    return router;
}
