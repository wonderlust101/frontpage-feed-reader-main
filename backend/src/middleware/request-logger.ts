import type { RequestHandler } from 'express';
import { logger } from '../config/logger';

const IMAGES_PREFIX = '/api/images/';
// Better Auth's reset link carries its token in the path; our emails link to the site instead, but the route still answers.
const RESET_TOKEN_PATH = /^(\/api\/auth\/reset-password\/)[^/]+/i;

/**
 * The app's first middleware: gives each request an id, sent back as `X-Request-Id` and kept in
 * `res.locals.requestId`, then logs one line when the response closes.
 *
 * @remarks The line has the id, method, path ({@link toLogPath}), status, duration, the reader's id when the route
 * loaded a session, and `aborted` when the client hung up first. Image requests log at debug: a page sends one per
 * icon. A client's own `X-Request-Id` is ignored, so nobody can plant ids in the logs.
 * @param req - The request.
 * @param res - The response; its `close` event fires once, whether it finished or not.
 * @param next - Passes on to the next middleware.
 */
export const requestLogger: RequestHandler = (req, res, next) => {
    const requestId = crypto.randomUUID();
    const startedAt = performance.now();

    res.locals.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    res.once('close', () => {
        const path = toLogPath(req.originalUrl);
        const userId = res.locals.auth?.user.id;
        const fields = {
            requestId,
            method: req.method,
            path,
            status: res.statusCode,
            durationMs: Math.round(performance.now() - startedAt),
            ...(userId && { userId }),
            ...(!res.writableFinished && { aborted: true }),
        };

        logger[path.startsWith(IMAGES_PREFIX) ? 'debug' : 'info'](fields, 'Request');
    });

    next();
};

/**
 * A request's URL as it may be logged: without the query string, which can carry a private feed token, and with a
 * password-reset token replaced.
 *
 * @param originalUrl - `req.originalUrl`, still percent-encoded, so it can't break a log line.
 * @returns The path, e.g. `/api/fetch` or `/api/auth/reset-password/:token`.
 */
export function toLogPath(originalUrl: string): string {
    const [path = ''] = originalUrl.split('?');

    return path.replace(RESET_TOKEN_PATH, '$1:token');
}
