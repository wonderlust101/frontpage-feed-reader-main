import type { Request, RequestHandler, Response } from 'express';
import { ipKeyGenerator, MemoryStore, rateLimit, type Options } from 'express-rate-limit';
import { TooManyRequestsError } from '../errors';
import { currentUser } from './require-auth';

interface PerIpRateLimitOptions {
    limit: number;
    windowMs: number;
    message: string;
    // Requests that never count, e.g. the site's own server reads.
    skip?: (req: Request) => boolean;
}

interface PerUserRateLimitOptions extends PerIpRateLimitOptions {
    // Answers that don't count toward the limit once sent, e.g. a refusal that sent no code.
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
    const store = new MemoryStore();
    const limiter = rateLimit({
        limit,
        windowMs,
        store,
        standardHeaders: false,
        legacyHeaders: false,
        keyGenerator: (_req, res) => currentUser(res).id,
        handler: rateLimitedHandler(message, windowMs),
    });

    if (!isFree)
        return limiter;

    // Not the library's skipFailedRequests: it also gives the try back to a reader who leaves before the answer, when the
    // work (an email, a feed fetched) was still done.
    return (req, res, next) =>
        limiter(req, res, (err?: unknown) => {
            // Read here, not at the end: another limiter on the route would write its own over it.
            const windowEnd = req.rateLimit?.resetTime;

            res.on('finish', () => {
                // An answer that comes after the window that counted it must not free a try in the next one.
                if (windowEnd && new Date() < windowEnd && isFree(res))
                    void store.decrement(currentUser(res).id);
            });

            next(err);
        });
}

/**
 * A per-visitor rate limit for routes that need no sign-in: the same 429 `rate_limited` answer as
 * {@link perUserRateLimit}, keyed by IP address ({@link visitorOf}). Create it once per router.
 *
 * @param options - The limit, its window, the message the visitor sees, and which requests skip it.
 * @returns The middleware.
 */
export function perIpRateLimit({ limit, windowMs, message, skip }: PerIpRateLimitOptions): RequestHandler {
    return rateLimit({
        limit,
        windowMs,
        standardHeaders: false,
        legacyHeaders: false,
        ...(skip && { skip }),
        keyGenerator: visitorOf,
        handler: rateLimitedHandler(message, windowMs),
    });
}

/**
 * Who sent a request that needs no sign-in: their IP address.
 *
 * @remarks The address is `X-Real-IP`, as for the sign-in limits (auth.service.ts): Railway's edge sets it and overwrites
 * one a visitor sends, while `req.ip` there is one of Railway's own machines. Behind any other proxy, check that first: a
 * header visitors can set themselves is no limit. Without it (locally) `req.ip` counts. IPv6 addresses are grouped by
 * network.
 * @param req - The request.
 * @returns A key for the visitor.
 */
export function visitorOf(req: Pick<Request, 'get' | 'ip'>): string {
    return ipKeyGenerator(req.get('X-Real-IP') ?? req.ip ?? '');
}

/**
 * What both limits do past their limit: pass errorHandler a 429 with the seconds left in the window.
 *
 * @param message - The message the client sees.
 * @param windowMs - The window, used when the reset time is unknown.
 * @returns The express-rate-limit handler.
 */
function rateLimitedHandler(message: string, windowMs: number): Options['handler'] {
    return (req, _res, next) => {
        const resetAt = req.rateLimit?.resetTime?.getTime() ?? Date.now() + windowMs;
        const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));

        next(new TooManyRequestsError('rate_limited', message, { retryAfterSeconds }));
    };
}
