import type { ApiErrorCode } from '@frontpage/shared';

export interface HttpErrorOptions {
    /** Whether trying again later might work; by default, from the status ({@link isRetryableStatus}). */
    retryable?: boolean;
    /** A feed server's own HTTP status, sent as `upstreamStatus` in the error body. */
    upstreamStatus?: number;
    /** The reader's existing subscription the error points at, sent as `subscriptionId`. */
    subscriptionId?: string;
    /** How long to wait before trying again, in seconds, sent as the Retry-After and X-Retry-After headers. */
    retryAfterSeconds?: number;
}

/**
 * An error the API reports on purpose. Throw the subclass for the status you mean; Express 5 forwards it to
 * errorHandler, which sends `{ error: { code, message, retryable } }` with that status.
 */
export class HttpError extends Error {
    readonly status: number;
    readonly code: ApiErrorCode;
    readonly retryable: boolean;
    readonly upstreamStatus: number | undefined;
    readonly subscriptionId: string | undefined;
    readonly retryAfterSeconds: number | undefined;

    /**
     * @param status - The HTTP status to answer with.
     * @param code - The error code the client sees (`ApiErrorCode`).
     * @param message - The message the client sees.
     * @param options - Whether it's retryable, and the extra fields the error body or headers carry.
     */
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

/**
 * Whether trying again later might work for an HTTP status.
 *
 * @param status - The status.
 * @returns True for server errors (5xx), request timeout (408) and rate limiting (429).
 */
export function isRetryableStatus(status: number): boolean {
    return status >= 500 || status === 408 || status === 429;
}

/** 400: the request itself is wrong, e.g. a missing or invalid feed URL. */
export class BadRequestError extends HttpError {
    /**
     * @param code - The error code the client sees (`ApiErrorCode`).
     * @param message - The message the client sees.
     * @param options - Whether it's retryable, and the extra fields the error body or headers carry.
     */
    constructor(code: ApiErrorCode, message: string, options?: HttpErrorOptions) {
        super(400, code, message, options);
    }
}

/** 401: the request needs a signed-in user and has no valid session. */
export class UnauthorizedError extends HttpError {
    /**
     * @param code - The error code the client sees (`ApiErrorCode`).
     * @param message - The message the client sees.
     * @param options - Whether it's retryable, and the extra fields the error body or headers carry.
     */
    constructor(code: ApiErrorCode, message: string, options?: HttpErrorOptions) {
        super(401, code, message, options);
    }
}

/** 404: the thing asked for doesn't exist. */
export class NotFoundError extends HttpError {
    /**
     * @param code - The error code the client sees (`ApiErrorCode`).
     * @param message - The message the client sees.
     * @param options - Whether it's retryable, and the extra fields the error body or headers carry.
     */
    constructor(code: ApiErrorCode, message: string, options?: HttpErrorOptions) {
        super(404, code, message, options);
    }
}

/** 409: the request clashes with what already exists, e.g. subscribing to a feed the reader already follows. */
export class ConflictError extends HttpError {
    /**
     * @param code - The error code the client sees (`ApiErrorCode`).
     * @param message - The message the client sees.
     * @param options - Whether it's retryable, and the extra fields the error body or headers carry.
     */
    constructor(code: ApiErrorCode, message: string, options?: HttpErrorOptions) {
        super(409, code, message, options);
    }
}

/** 413: the request body is too big. (A downloaded feed that is too big is a 422 `too_large`: the request was fine.) */
export class PayloadTooLargeError extends HttpError {
    /**
     * @param code - The error code the client sees (`ApiErrorCode`).
     * @param message - The message the client sees.
     * @param options - Whether it's retryable, and the extra fields the error body or headers carry.
     */
    constructor(code: ApiErrorCode, message: string, options?: HttpErrorOptions) {
        super(413, code, message, options);
    }
}

/** 422: we received something, but it isn't usable, e.g. a web page instead of a feed. */
export class UnprocessableEntityError extends HttpError {
    /**
     * @param code - The error code the client sees (`ApiErrorCode`).
     * @param message - The message the client sees.
     * @param options - Whether it's retryable, and the extra fields the error body or headers carry.
     */
    constructor(code: ApiErrorCode, message: string, options?: HttpErrorOptions) {
        super(422, code, message, options);
    }
}

interface WebPageErrorOptions {
    checkedPaths?: boolean;
    bodyLinks?: readonly string[];
}

/**
 * 422 `not_a_feed` for a web page, carrying the feed the page links to, so subscribing can follow it once. The client
 * sees the same error as for any other non-feed.
 */
export class WebPageError extends UnprocessableEntityError {
    readonly pageUrl: string;
    readonly feedLink: string | null;
    readonly bodyLinks: readonly string[];

    /**
     * @param pageUrl - The page's final URL, after redirects.
     * @param feedLink - The feed its `<head>` links to, or null.
     * @param options - `checkedPaths`: the site's usual feed addresses were tried too, and none held a feed.
     * `bodyLinks`: feed-like links in the page's body, for a page with no `feedLink`.
     */
    constructor(pageUrl: string, feedLink: string | null, { checkedPaths = false, bodyLinks = [] }: WebPageErrorOptions = {}) {
        super('not_a_feed', webPageMessage(feedLink, checkedPaths));
        this.pageUrl = pageUrl;
        this.feedLink = feedLink;
        this.bodyLinks = bodyLinks;
    }
}

/**
 * What a web page's not_a_feed says, by how far the search for its feed went.
 *
 * @param feedLink - The feed the page links to, or null.
 * @param checkedPaths - Whether the site's usual feed addresses were tried too.
 * @returns The message.
 */
function webPageMessage(feedLink: string | null, checkedPaths: boolean): string {
    if (feedLink)
        return 'This URL points to a web page, not an RSS or Atom feed';

    return checkedPaths ? 'No feed on this site or at its usual feed addresses' : "This page doesn't link to an RSS or Atom feed";
}

/** 429: the caller hit a rate limit; trying again later works (retryable). */
export class TooManyRequestsError extends HttpError {
    /**
     * @param code - The error code the client sees (`ApiErrorCode`).
     * @param message - The message the client sees.
     * @param options - Whether it's retryable, and the extra fields the error body or headers carry.
     */
    constructor(code: ApiErrorCode, message: string, options?: HttpErrorOptions) {
        super(429, code, message, options);
    }
}

/** 502: another server we depend on (a feed's server) failed or couldn't be reached. */
export class BadGatewayError extends HttpError {
    /**
     * @param code - The error code the client sees (`ApiErrorCode`).
     * @param message - The message the client sees.
     * @param options - Whether it's retryable, and the extra fields the error body or headers carry.
     */
    constructor(code: ApiErrorCode, message: string, options?: HttpErrorOptions) {
        super(502, code, message, options);
    }
}

/** 503: we are too busy right now; trying again shortly works (retryable). */
export class ServiceUnavailableError extends HttpError {
    /**
     * @param code - The error code the client sees (`ApiErrorCode`).
     * @param message - The message the client sees.
     * @param options - Whether it's retryable, and the extra fields the error body or headers carry.
     */
    constructor(code: ApiErrorCode, message: string, options?: HttpErrorOptions) {
        super(503, code, message, options);
    }
}

/** 504: another server we depend on took too long to answer. */
export class GatewayTimeoutError extends HttpError {
    /**
     * @param code - The error code the client sees (`ApiErrorCode`).
     * @param message - The message the client sees.
     * @param options - Whether it's retryable, and the extra fields the error body or headers carry.
     */
    constructor(code: ApiErrorCode, message: string, options?: HttpErrorOptions) {
        super(504, code, message, options);
    }
}
