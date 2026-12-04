// The browser's calls to the API. The session cookie is shared across the site and API domain, so each request sends
// it; every failure comes back as data instead of a throw.

import 'client-only';
import type { ApiErrorCode, ApiErrorResponse } from '@frontpage/shared';

// `status` is 0 when the request never reached the API; `offline` says whether the browser was offline then.
export interface RequestFailure {
    status: number;
    code?: ApiErrorCode;
    retryable: boolean;
    offline?: boolean;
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

// `path` starts at /api, e.g. `/api/categories/${id}`. A 204 answers with `undefined` as its data. `signal` cancels
// it early (the query cache stops reads a write has overtaken); the timeout applies either way.
export async function apiRequest<T>(method: Method, path: string, body?: unknown, signal?: AbortSignal): Promise<RequestResult<T>> {
    try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}${path}`, {
            method,
            credentials: 'include',
            headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
            body: body === undefined ? undefined : JSON.stringify(body),
            signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]) : AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });

        if (res.status === 204)
            return { data: undefined as T, failure: null };

        if (res.ok)
            return { data: (await res.json()) as T, failure: null };

        // A proxy or crash page may answer with HTML, so a missing body falls back to the status.
        const error = ((await res.json().catch(() => null)) as ApiErrorResponse | null)?.error;

        return { data: null, failure: { status: res.status, code: error?.code, retryable: error?.retryable ?? res.status >= 500 } };
    } catch {
        return { data: null, failure: { status: 0, retryable: true, offline: typeof navigator !== 'undefined' && navigator.onLine === false } };
    }
}

// A read for the query cache: the data, or a RequestError.
export async function apiQuery<T>(path: string, signal?: AbortSignal): Promise<T> {
    const { data, failure } = await apiRequest<T>('GET', path, undefined, signal);

    if (failure)
        throw new RequestError(failure);

    return data;
}
