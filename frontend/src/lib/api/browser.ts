// The browser's calls to the API. The session cookie is shared across the site and API domain, so each request sends
// it; every failure comes back as data instead of a throw.

import 'client-only';
import type { ApiErrorCode, ApiErrorResponse } from '@frontpage/shared';
import { fromShownReader } from '../shown-reader';

// `status` is 0 when the request never reached the API; `offline` says whether the browser was offline then.
export interface RequestFailure {
    status: number;
    code?: ApiErrorCode;
    retryable: boolean;
    offline?: boolean;
    // It was given up on, after its time limit.
    timedOut?: true;
    // Seconds the API asked to wait, from a 429's Retry-After.
    retryAfterSeconds?: number;
    // The reader's existing subscription an `already_subscribed` points at.
    subscriptionId?: string;
    // A feed site's own HTTP status, for an error about its answer (`http_4xx`: a 403 is a site that blocks readers).
    upstreamStatus?: number;
}

export type RequestResult<T> = { data: T; failure: null } | { data: null; failure: RequestFailure };

export type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

const REQUEST_TIMEOUT_MS = 10_000;

// A failed read, thrown for the query cache (which needs a throw to know a read failed). It carries the same failure
// that writes get as data.
export class RequestError extends Error {
    readonly failure: RequestFailure;

    constructor(failure: RequestFailure) {
        super(`API request failed with status ${failure.status}`);
        this.failure = failure;
    }
}

// The cookie goes along unless `credentials` says otherwise: a guest's reads send `'omit'`, so no reader's data can come back.
export interface RequestOptions { timeoutMs?: number; credentials?: RequestCredentials }

// `path` starts at /api, e.g. `/api/categories/${id}`. A 204 answers with `undefined` as its data. `signal` cancels
// it early (the query cache stops reads a write has overtaken); the timeout (10 s, or `timeoutMs`) applies either way.
export async function apiRequest<T>(method: Method, path: string, body?: unknown, signal?: AbortSignal, options?: RequestOptions): Promise<RequestResult<T>> {
    const timeout = AbortSignal.timeout(options?.timeoutMs ?? REQUEST_TIMEOUT_MS);
    const credentials = options?.credentials ?? 'include';

    try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}${credentials === 'omit' ? path : fromShownReader(path)}`, {
            method,
            credentials,
            headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
            body: body === undefined ? undefined : JSON.stringify(body),
            signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        });

        if (res.status === 204)
            return { data: undefined as T, failure: null };

        if (res.ok)
            return { data: (await res.json()) as T, failure: null };

        // A proxy or crash page may answer with HTML, so a missing body falls back to the status.
        const error = ((await res.json().catch(() => null)) as ApiErrorResponse | null)?.error;

        const failure: RequestFailure = { status: res.status, code: error?.code, retryable: error?.retryable ?? res.status >= 500 };

        if (error?.subscriptionId)
            failure.subscriptionId = error.subscriptionId;

        if (error?.upstreamStatus)
            failure.upstreamStatus = error.upstreamStatus;

        const retryAfter = Number(res.headers.get('Retry-After'));

        if (res.status === 429 && retryAfter > 0)
            failure.retryAfterSeconds = retryAfter;

        return { data: null, failure };
    } catch {
        const offline = typeof navigator !== 'undefined' && navigator.onLine === false;

        return { data: null, failure: { status: 0, retryable: true, offline, ...(timeout.aborted && { timedOut: true }) } };
    }
}

// A read for the query cache: the data, or a RequestError.
export async function apiQuery<T>(path: string, signal?: AbortSignal, options?: RequestOptions): Promise<T> {
    const { data, failure } = await apiRequest<T>('GET', path, undefined, signal, options);

    if (failure)
        throw new RequestError(failure);

    return data;
}
