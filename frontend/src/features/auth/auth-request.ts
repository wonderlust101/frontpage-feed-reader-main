// Better Auth only sends the wait after too many attempts in a 429's X-Retry-After header, which its error object
// leaves out, so each call gets an onError hook that captures it, and the time limit every browser request has.

// `status` is 0 when the request never reached the server; `offline` says whether the browser was offline then.
export interface AuthFailure {
    code?: string;
    status: number;
    offline?: boolean;
    retryAfterSeconds?: number;
}

interface AuthFetchOptions { onError: (context: { response: Response }) => void; signal: AbortSignal; query?: { reader: string } }

type CallResult<T> = { data: T; error: null } | { data: null; error: { code?: string; status: number } };

type RequestResult<T> = { data: T; failure: null } | { data: null; failure: AuthFailure };

// As lib/api/browser.ts.
const REQUEST_TIMEOUT_MS = 10_000;

// `call` must pass `fetchOptions` on to the auth client, or it has no time limit and the 429 wait is never captured.
// `readerId`: for a change to an account, the reader the page shows. Once somebody else has signed in, in another tab, the
// API answers 401 instead of changing theirs.
export async function authRequest<T>(call: (fetchOptions: AuthFetchOptions) => Promise<CallResult<T>>, readerId?: string): Promise<RequestResult<T>> {
    let retryAfterSeconds: number | undefined;
    const fetchOptions: AuthFetchOptions = {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        query: readerId ? { reader: readerId } : undefined,
        onError({ response }) {
            const seconds = Number(response.headers.get('X-Retry-After'));

            retryAfterSeconds = Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
        },
    };

    try {
        const result = await call(fetchOptions);

        if (result.error)
            return { data: null, failure: { code: result.error.code, status: result.error.status, retryAfterSeconds } };

        return { data: result.data, failure: null };
    } catch {
        return { data: null, failure: { status: 0, offline: typeof navigator !== 'undefined' && navigator.onLine === false } };
    }
}
