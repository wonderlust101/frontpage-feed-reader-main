// Server-side client for the Express API; next.config.ts sets API_URL for each deployment.

import 'server-only';
import type { Category, CategoryListResponse, CategoryResponse, HealthResponse, SessionResponse, SubscriptionListResponse } from '@frontpage/shared';

const API_URL = process.env.API_URL;

const REQUEST_TIMEOUT_MS = 5000;

// null instead of throwing when the API is down, answers with an error or takes over 5 seconds.
export async function getHealth(): Promise<HealthResponse | null> {
    try {
        const res = await fetch(`${API_URL}/api/health`, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });

        if (!res.ok)
            return null;

        return (await res.json()) as HealthResponse;
    } catch {
        return null;
    }
}

// null when nobody is signed in; throws when the API can't say, so the page shows its error boundary.
export async function getSession(cookieHeader: string): Promise<SessionResponse> {
    if (!cookieHeader)
        return null;

    const res = await fetch(`${API_URL}/api/auth/get-session`, {
        headers: { cookie: cookieHeader },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (res.status === 401)
        return null;

    if (!res.ok)
        throw new Error(`Session check failed with status ${res.status}`);

    return (await res.json()) as SessionResponse;
}

// null when signed out, on any error or after 5 seconds, so the reader's shell still renders and can offer a retry.
export async function getCategories(cookieHeader: string): Promise<CategoryListResponse | null> {
    if (!cookieHeader)
        return null;

    try {
        const res = await fetch(`${API_URL}/api/categories`, {
            headers: { cookie: cookieHeader },
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });

        if (!res.ok)
            return null;

        return (await res.json()) as CategoryListResponse;
    } catch {
        return null;
    }
}

// null when signed out, on any error or after 5 seconds, so the reader's shell still renders and Settings can offer a retry.
export async function getSubscriptions(cookieHeader: string): Promise<SubscriptionListResponse | null> {
    if (!cookieHeader)
        return null;

    try {
        const res = await fetch(`${API_URL}/api/subscriptions`, {
            headers: { cookie: cookieHeader },
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });

        if (!res.ok)
            return null;

        return (await res.json()) as SubscriptionListResponse;
    } catch {
        return null;
    }
}

// One of the reader's categories, without counts. null when they have no such category (or are signed out: the page's
// own sign-in check redirects); throws when the API can't say, so error.tsx shows.
export async function getCategory(cookieHeader: string, id: string): Promise<Category | null> {
    // The id comes from the URL, so it is encoded to stay a single path segment.
    const res = await fetch(`${API_URL}/api/categories/${encodeURIComponent(id)}`, {
        headers: { cookie: cookieHeader },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (res.status === 404 || res.status === 401)
        return null;

    if (!res.ok)
        throw new Error(`Category check failed with status ${res.status}`);

    return ((await res.json()) as CategoryResponse).category;
}
