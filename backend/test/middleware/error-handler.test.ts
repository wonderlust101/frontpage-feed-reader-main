import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test';
import { APIError } from 'better-auth/api';
import { DrizzleQueryError } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { logger } from '../../src/config/logger';
import { errorHandler } from '../../src/middleware/error-handler';
import { BadGatewayError, ConflictError, GatewayTimeoutError, ServiceUnavailableError, TooManyRequestsError } from '../../src/errors';

// A minimal fake Express Response that records the status, headers and JSON body, so the error handler can be tested without a server.
function fakeRes() {
    const sent: { status?: number; body?: unknown } = {};
    const headers: Record<string, string> = {};
    const res = {
        locals: { requestId: 'req-1' },
        set: mock((name: string, value: string) => {
            headers[name] = value;

            return res;
        }),
        status: mock((code: number) => {
            sent.status = code;

            return res;
        }),
        json: mock((body: unknown) => {
            sent.body = body;

            return res;
        }),
    };

    return { res: res as unknown as Response, sent, headers };
}

// Runs the error handler on `err` and returns the status and body it sent.
function handle(err: unknown) {
    return handleWithHeaders(err).sent;
}

// Like handle(), plus the headers it set.
function handleWithHeaders(err: unknown) {
    const { res, sent, headers } = fakeRes();

    errorHandler(err, { method: 'POST', originalUrl: '/api/items/read?x=1' } as Request, res, (() => {}) as NextFunction);

    return { sent, headers };
}

afterEach(() => {
    mock.restore();
});

describe('errorHandler', () => {
    test('sends an HttpError with its status, code and retryable flag', () => {
        expect(handle(new GatewayTimeoutError('timeout', 'The feed took longer than 10s to respond'))).toEqual({
            status: 504,
            body: { error: { code: 'timeout', message: 'The feed took longer than 10s to respond', retryable: true } },
        });
    });

    test('sends a feed server\'s own status as `upstreamStatus`, never as `status`', () => {
        const err = new BadGatewayError('http_4xx', 'The feed server responded with 404', { upstreamStatus: 404, retryable: false });

        expect(handle(err)).toEqual({
            status: 502,
            body: { error: { code: 'http_4xx', message: 'The feed server responded with 404', retryable: false, upstreamStatus: 404 } },
        });
    });

    test('a conflict that names the existing subscription sends its id as `subscriptionId`', () => {
        const err = new ConflictError('already_subscribed', 'You already follow this feed', { subscriptionId: 'sub-1' });

        expect(handle(err)).toEqual({
            status: 409,
            body: { error: { code: 'already_subscribed', message: 'You already follow this feed', retryable: false, subscriptionId: 'sub-1' } },
        });
    });

    test('a rate limit error is a retryable 429 without extra keys', () => {
        expect(handle(new TooManyRequestsError('rate_limited', 'Slow down'))).toEqual({
            status: 429,
            body: { error: { code: 'rate_limited', message: 'Slow down', retryable: true } },
        });
    });

    test('an error with retryAfterSeconds sends it as Retry-After and X-Retry-After, outside the body', () => {
        const { sent, headers } = handleWithHeaders(new TooManyRequestsError('rate_limited', 'Busy', { retryAfterSeconds: 5 }));

        expect(headers).toEqual({ 'Retry-After': '5', 'X-Retry-After': '5' });
        expect(sent.body).toEqual({ error: { code: 'rate_limited', message: 'Busy', retryable: true } });
    });

    test('ServiceUnavailableError is a 503 HttpError and sets Retry-After', () => {
        const { sent, headers } = handleWithHeaders(new ServiceUnavailableError('busy', 'Busy', { retryAfterSeconds: 1 }));

        expect(sent).toEqual({ status: 503, body: { error: { code: 'busy', message: 'Busy', retryable: true } } });
        expect(headers).toEqual({ 'Retry-After': '1', 'X-Retry-After': '1' });
    });

    test('an error without retryAfterSeconds sets no header', () => {
        expect(handleWithHeaders(new TooManyRequestsError('rate_limited', 'Slow down')).headers).toEqual({});
    });

    test('malformed JSON from the body parser → 400 invalid_json', () => {
        const err = Object.assign(new SyntaxError('Unexpected token n'), { status: 400, type: 'entity.parse.failed' });

        expect(handle(err)).toEqual({
            status: 400,
            body: { error: { code: 'invalid_json', message: 'The request body is not valid JSON', retryable: false } },
        });
    });

    test('a request body over its size limit → 413 payload_too_large, naming the limit', () => {
        const err = Object.assign(new Error('request entity too large'), { status: 413, type: 'entity.too.large', limit: 102_400 });

        expect(handle(err)).toEqual({
            status: 413,
            body: { error: { code: 'payload_too_large', message: 'The request body is larger than the 100 KB limit', retryable: false } },
        });
    });

    test('other Express client errors keep their status as bad_request', () => {
        const err = Object.assign(new Error('unsupported charset "UTF-7"'), { status: 415, type: 'charset.unsupported' });

        expect(handle(err)).toEqual({
            status: 415,
            body: { error: { code: 'bad_request', message: 'unsupported charset "UTF-7"', retryable: false } },
        });
    });

    test('unexpected errors → generic 500 that hides the message, and are logged', () => {
        const log = spyOn(logger, 'error');
        const sent = handle(new Error('db password is hunter2'));

        expect(sent).toEqual({
            status: 500,
            body: { error: { code: 'internal_error', message: 'Internal server error', retryable: true } },
        });
        expect(JSON.stringify(sent.body)).not.toContain('hunter2');
        expect(log).toHaveBeenCalledTimes(1);
    });

    test('a 500 is logged with the request id, method and path without its query string', () => {
        const log = spyOn(logger, 'error');

        handle(new Error('boom'));

        expect(log).toHaveBeenCalledWith({ requestId: 'req-1', method: 'POST', path: '/api/items/read', error: expect.stringContaining('boom') }, 'Request failed');
    });

    test('a failed query is logged without its SQL or values', () => {
        const log = spyOn(logger, 'error');
        const sent = handle(new DrizzleQueryError('select * from users where email = $1', ['secret@example.com'], new Error('boom')));
        const printed = JSON.stringify(log.mock.calls);

        expect(sent).toEqual({
            status: 500,
            body: { error: { code: 'internal_error', message: 'Internal server error', retryable: true } },
        });
        expect(log).toHaveBeenCalledTimes(1);
        expect(printed).not.toContain('secret@example.com');
        expect(printed).not.toContain('Failed query');
    });

    test('a Better Auth 500 answers internal_error JSON', () => {
        const log = spyOn(logger, 'error');

        expect(handle(new APIError('INTERNAL_SERVER_ERROR', { message: 'Failed to get session' }))).toEqual({
            status: 500,
            body: { error: { code: 'internal_error', message: 'Internal server error', retryable: true } },
        });
        expect(log).toHaveBeenCalledTimes(1);
    });

    test('a Better Auth 4xx keeps its status', () => {
        expect(handle(new APIError('UNAUTHORIZED')).status).toBe(401);
    });

    test('expected errors are not logged', () => {
        const log = spyOn(logger, 'error');

        handle(new BadGatewayError('network', 'Could not reach the feed'));
        expect(log).not.toHaveBeenCalled();
    });
});
