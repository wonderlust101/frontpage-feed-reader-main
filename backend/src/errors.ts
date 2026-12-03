// The errors the API reports on purpose: HttpError and one subclass per HTTP status. Throw the subclass for the status
// you mean; Express 5 forwards it to errorHandler, which sends { error: { code, message, retryable } }.

import type { ApiErrorCode } from '@frontpage/shared';

export type HttpErrorOptions = {
    retryable?: boolean;
    upstreamStatus?: number;
    subscriptionId?: string;
    retryAfterSeconds?: number;
};

// `upstreamStatus` is a feed server's own status (sent as `status`); `subscriptionId` points at an existing subscription;
// `retryAfterSeconds` is sent as the X-Retry-After header.
export class HttpError extends Error {
    readonly status: number;
    readonly code: ApiErrorCode;
    readonly retryable: boolean;
    readonly upstreamStatus: number | undefined;
    readonly subscriptionId: string | undefined;
    readonly retryAfterSeconds: number | undefined;

    constructor(status: number, code: ApiErrorCode, message: string, options: HttpErrorOptions = {}) {
        super(message);
        this.name = new.target.name;
        this.status = status;
        this.code = code;
        this.retryable = options.retryable ?? isRetryableStatus(status);
        this.upstreamStatus = options.upstreamStatus;
        this.subscriptionId = options.subscriptionId;
        this.retryAfterSeconds = options.retryAfterSeconds;
    }
}

// True for statuses where trying again later might work: server errors (5xx), request timeout (408) and rate limiting (429).
export function isRetryableStatus(status: number): boolean {
    return status >= 500 || status === 408 || status === 429;
}

// 400: the request itself is wrong, e.g. a missing or invalid feed URL.
export class BadRequestError extends HttpError {
    constructor(code: ApiErrorCode, message: string, options?: HttpErrorOptions) {
        super(400, code, message, options);
    }
}

// 401: the request needs a signed-in user and has no valid session.
export class UnauthorizedError extends HttpError {
    constructor(code: ApiErrorCode, message: string, options?: HttpErrorOptions) {
        super(401, code, message, options);
    }
}

// 404: the thing asked for doesn't exist.
export class NotFoundError extends HttpError {
    constructor(code: ApiErrorCode, message: string, options?: HttpErrorOptions) {
        super(404, code, message, options);
    }
}

// 409: the request clashes with what already exists, e.g. subscribing to a feed the reader already follows.
export class ConflictError extends HttpError {
    constructor(code: ApiErrorCode, message: string, options?: HttpErrorOptions) {
        super(409, code, message, options);
    }
}

// 413: the request or the downloaded feed is too big.
export class PayloadTooLargeError extends HttpError {
    constructor(code: ApiErrorCode, message: string, options?: HttpErrorOptions) {
        super(413, code, message, options);
    }
}

// 422: we received something, but it isn't usable, e.g. a web page instead of a feed.
export class UnprocessableEntityError extends HttpError {
    constructor(code: ApiErrorCode, message: string, options?: HttpErrorOptions) {
        super(422, code, message, options);
    }
}

// 429: the caller hit a rate limit; trying again later works (retryable).
export class TooManyRequestsError extends HttpError {
    constructor(code: ApiErrorCode, message: string, options?: HttpErrorOptions) {
        super(429, code, message, options);
    }
}

// 502: another server we depend on (a feed's server) failed or couldn't be reached.
export class BadGatewayError extends HttpError {
    constructor(code: ApiErrorCode, message: string, options?: HttpErrorOptions) {
        super(502, code, message, options);
    }
}

// 503: a part of the API is switched off or down right now (e.g. no database configured).
export class ServiceUnavailableError extends HttpError {
    constructor(code: ApiErrorCode, message: string, options?: HttpErrorOptions) {
        super(503, code, message, options);
    }
}

// 504: another server we depend on took too long to answer.
export class GatewayTimeoutError extends HttpError {
    constructor(code: ApiErrorCode, message: string, options?: HttpErrorOptions) {
        super(504, code, message, options);
    }
}
