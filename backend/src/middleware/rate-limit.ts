import type { Request, RequestHandler, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { TooManyRequestsError } from '../errors';
import { currentUser } from './require-auth';

interface PerUserRateLimitOptions {
    limit: number;
    windowMs: number;
    message: string;
    // Answers that don't count toward the limit once sent, e.g. a 409 for a feed already followed (nothing was fetched).
    isFree?: (res: Response) => boolean;
}

/**
 * A per-reader rate limit: past `limit` requests in `windowMs`, the reader gets 429 `rate_limited` with the wait in
 * `Retry-After` and `X-Retry-After` (errorHandler sets both).
 *
 * @remarks Keyed by the reader's id, so it goes after requireAuth. The count lives in this process (enough for the one
 * Railway server) and resets on restart. Create it once per router, not per request.
 * @param options - The limit, its window, the message the reader sees, and which answers are free.
 * @returns The middleware.
 */
export function perUserRateLimit({ limit, windowMs, message, isFree }: PerUserRateLimitOptions): RequestHandler {
    return rateLimit({
        limit,
        windowMs,
        standardHeaders: false,
        legacyHeaders: false,
        keyGenerator: (_req, res) => currentUser(res).id,
        ...(isFree && { skipFailedRequests: true, requestWasSuccessful: (_req: Request, res: Response) => !isFree(res) }),
        handler: (req, _res, next) => {
            const resetAt = req.rateLimit?.resetTime?.getTime() ?? Date.now() + windowMs;
            const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));

            next(new TooManyRequestsError('rate_limited', message, { retryAfterSeconds }));
        },
    });
}
