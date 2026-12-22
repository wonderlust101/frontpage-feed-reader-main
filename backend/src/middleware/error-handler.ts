import type { ErrorRequestHandler } from 'express';
import type { ApiErrorResponse } from '@frontpage/shared';
import { HttpError, PayloadTooLargeError } from '../errors';
import { describeError } from '../lib/error-code';

/** Fields Express's own errors carry, and Better Auth's `APIError` (a word `status`, the number in `statusCode`). */
interface ExpressError { status?: number | string; statusCode?: number; type?: string; message?: string; limit?: number }

/**
 * Express's last middleware: every error thrown in a route ends up here and is sent as the standard JSON error body
 * `{ error: { code, message, retryable } }`, plus `Retry-After` and `X-Retry-After` when the error says how long to wait.
 *
 * @remarks Unexpected errors (bugs) are logged with `describeError` (no SQL values or Postgres messages) and answered
 * with a generic 500 that hides the details.
 * @param err - What the route threw.
 * @param _req - The request (unused).
 * @param res - The response to send the error body on.
 * @param _next - Required by Express to recognise an error handler (unused).
 */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    const error = toHttpError(err);

    if (error.code === 'internal_error')
        console.error(describeError(err));

    const body: ApiErrorResponse = {
        error: {
            code: error.code,
            message: error.message,
            retryable: error.retryable,
            ...(error.upstreamStatus !== undefined && { upstreamStatus: error.upstreamStatus }),
            ...(error.subscriptionId !== undefined && { subscriptionId: error.subscriptionId }),
        },
    };

    // Both headers, both exposed through CORS: Retry-After is the standard one, and Better Auth's own 429s send only
    // X-Retry-After, so a client reading that works on every route.
    if (error.retryAfterSeconds !== undefined) {
        res.set('Retry-After', String(error.retryAfterSeconds));
        res.set('X-Retry-After', String(error.retryAfterSeconds));
    }

    res.status(error.status).json(body);
};

/**
 * Any thrown value as an HttpError.
 *
 * @param err - What was thrown.
 * @returns Ours as they are; Express's own 4xx (e.g. bad JSON) and Better Auth's with their status; anything else as a
 * 500 `internal_error`.
 */
function toHttpError(err: unknown): HttpError {
    if (err instanceof HttpError)
        return err;

    const expressError: ExpressError = isExpressError(err) ? err : {};
    const status = typeof expressError.status === 'number' ? expressError.status : (expressError.statusCode ?? 500);

    if (status < 400 || status >= 500)
        return new HttpError(500, 'internal_error', 'Internal server error');

    if (expressError.type === 'entity.parse.failed')
        return new HttpError(status, 'invalid_json', 'The request body is not valid JSON');

    // Express's body parser says which limit applied: 100 KB on most routes, 1 MB on the feed restore.
    if (expressError.type === 'entity.too.large') {
        const message = expressError.limit ? `The request body is larger than the ${Math.round(expressError.limit / 1024)} KB limit` : 'The request body is too large';

        return new PayloadTooLargeError('payload_too_large', message);
    }

    return new HttpError(status, 'bad_request', expressError.message || 'Bad request');
}

/**
 * Whether a thrown value is an object, so Express's error fields (`status`, `type`, `message`) can be read from it.
 *
 * @param value - What was thrown.
 * @returns True for any non-null object.
 */
function isExpressError(value: unknown): value is ExpressError {
    return typeof value === 'object' && value !== null;
}
