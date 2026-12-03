// Express's last middleware: every error thrown in a route ends up here and is sent as the standard JSON error body.

import type { ErrorRequestHandler } from 'express';
import type { ApiErrorResponse } from '@frontpage/shared';
import { HttpError } from '../errors';

// What Express's own errors (e.g. from the JSON body parser) carry.
interface ExpressError { status?: number; type?: string; message?: string }

// Unexpected errors (bugs) are logged and answered with a generic 500 that hides the details.
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    const error = toHttpError(err);

    if (error.code === 'internal_error')
        console.error(err);

    const body: ApiErrorResponse = {
        error: {
            code: error.code,
            message: error.message,
            retryable: error.retryable,
            ...(error.upstreamStatus !== undefined && { status: error.upstreamStatus }),
            ...(error.subscriptionId !== undefined && { subscriptionId: error.subscriptionId }),
        },
    };

    // The header CORS exposes, so a cross-origin page can tell the reader how long to wait.
    if (error.retryAfterSeconds !== undefined)
        res.set('X-Retry-After', String(error.retryAfterSeconds));

    res.status(error.status).json(body);
};

// Any thrown value as an HttpError: ours pass through, Express's own 4xx (e.g. bad JSON) keep their status, anything else becomes a 500.
function toHttpError(err: unknown): HttpError {
    if (err instanceof HttpError)
        return err;

    const expressError: ExpressError = isExpressError(err) ? err : {};
    const status = expressError.status ?? 500;

    if (status < 400 || status >= 500)
        return new HttpError(500, 'internal_error', 'Internal server error');

    if (expressError.type === 'entity.parse.failed')
        return new HttpError(status, 'invalid_json', 'The request body is not valid JSON');

    return new HttpError(status, 'bad_request', expressError.message || 'Bad request');
}

function isExpressError(value: unknown): value is ExpressError {
    return typeof value === 'object' && value !== null;
}
