import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { TooManyRequestsError } from '../errors';
import { currentUser } from './require-auth';

interface PerUserRateLimitOptions {
    limit: number;
    windowMs: number;
    message: string;
}

/**
 * A per-reader rate limit: past `limit` requests in `windowMs`, the reader gets 429 `rate_limited` with the wait in
 * `X-Retry-After` (the header CORS exposes).
 *
 * @remarks Keyed by the reader's id, so it goes after requireAuth. The count lives in this process (enough for the one
 * Railway server) and resets on restart. Create it once per router, not per request.
 * @param options - The limit, its window and the message the reader sees.
 * @returns The middleware.
 */
export function perUserRateLimit({ limit, windowMs, message }: PerUserRateLimitOptions): RequestHandler {
    return rateLimit({
        limit,
        windowMs,
        standardHeaders: false,
        legacyHeaders: false,
        keyGenerator: (_req, res) => currentUser(res).id,
        handler: (req, res, next) => {
            const resetAt = req.rateLimit?.resetTime?.getTime() ?? Date.now() + windowMs;
            const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));

            res.set('X-Retry-After', String(retryAfterSeconds));
            next(new TooManyRequestsError('rate_limited', message));
        },
    });
}
