// The browser's calls to the categories API. The session cookie is shared across the site and API domain, so each
// request sends it; every failure comes back as data instead of a throw.

import 'client-only';
import type { ApiErrorCode, ApiErrorResponse } from '@frontpage/shared';

// `status` is 0 when the request never reached the API; `offline` says whether the browser was offline then.
export type RequestFailure = {
    status: number;
    code?: ApiErrorCode;
    retryable: boolean;
    offline?: boolean;
};

export type RequestResult<T> = { data: T; failure: null } | { data: null; failure: RequestFailure };

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

const REQUEST_TIMEOUT_MS = 10_000;

// `path` follows /api/categories, e.g. '' or `/${id}`.
export async function categoryRequest<T>(method: Method, path: string, body?: unknown): Promise<RequestResult<T>> {
    try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/categories${path}`, {
            method,
            credentials: 'include',
            headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
            body: body === undefined ? undefined : JSON.stringify(body),
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });

        if (res.ok)
            return { data: (await res.json()) as T, failure: null };

        // A proxy or crash page may answer with HTML, so a missing body falls back to the status.
        const error = ((await res.json().catch(() => null)) as ApiErrorResponse | null)?.error;

        return { data: null, failure: { status: res.status, code: error?.code, retryable: error?.retryable ?? res.status >= 500 } };
    } catch {
        return { data: null, failure: { status: 0, retryable: true, offline: typeof navigator !== 'undefined' && navigator.onLine === false } };
    }
}
