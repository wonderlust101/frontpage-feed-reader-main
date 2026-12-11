// Server-side client for the Express API; next.config.ts sets API_URL for each deployment.

import 'server-only';
import type { Category, CategoryListResponse, CategoryResponse, HealthResponse, ItemListResponse, ItemResponse, PreferencesResponse, SessionResponse, SubscriptionListResponse } from '@frontpage/shared';

const API_URL = process.env.API_URL;

const REQUEST_TIMEOUT_MS = 5000;

// null instead of throwing when the API is down, answers with an error or takes over 5 seconds.
export async function getHealth(): Promise<HealthResponse | null> {
    return readOrNull<HealthResponse>('/api/health');
}

// null when nobody is signed in; throws when the API can't say, so the page shows its error boundary.
export async function getSession(cookieHeader: string): Promise<SessionResponse> {
    if (!cookieHeader)
        return null;

    const res = await apiGet('/api/auth/get-session', cookieHeader);

    if (res.status === 401)
        return null;

    if (!res.ok)
        throw new Error(`Session check failed with status ${res.status}`);

    return (await res.json()) as SessionResponse;
}

// null when signed out, on any error or after 5 seconds, so the reader's shell still renders and can offer a retry.
export async function getCategories(cookieHeader: string): Promise<CategoryListResponse | null> {
    return cookieHeader ? readOrNull<CategoryListResponse>('/api/categories', cookieHeader) : null;
}

// null when signed out, on any error or after 5 seconds, so the reader's shell still renders and Settings can offer a retry.
export async function getSubscriptions(cookieHeader: string): Promise<SubscriptionListResponse | null> {
    return cookieHeader ? readOrNull<SubscriptionListResponse>('/api/subscriptions', cookieHeader) : null;
}

// null when signed out, on any error or after 5 seconds, so the reader's shell still renders and the layout falls back to List.
export async function getPreferences(cookieHeader: string): Promise<PreferencesResponse | null> {
    return cookieHeader ? readOrNull<PreferencesResponse>('/api/preferences', cookieHeader) : null;
}

// One page of an article list; `path` is itemListPath's. null when signed out, on any error or after 5 seconds, so the
// list falls back to reading it in the browser.
export async function getItems(cookieHeader: string, path: string): Promise<ItemListResponse | null> {
    return cookieHeader ? readOrNull<ItemListResponse>(path, cookieHeader) : null;
}

// One of the reader's categories, without counts. null when they have no such category (or are signed out: the page's
// own sign-in check redirects); throws when the API can't say, so error.tsx shows.
export async function getCategory(cookieHeader: string, id: string): Promise<Category | null> {
    // The id comes from the URL, so it is encoded to stay a single path segment.
    const res = await apiGet(`/api/categories/${encodeURIComponent(id)}`, cookieHeader);

    if (res.status === 404 || res.status === 401)
        return null;

    if (!res.ok)
        throw new Error(`Category check failed with status ${res.status}`);

    return ((await res.json()) as CategoryResponse).category;
}

// One article and its neighbours; `path` is itemPath's. null when the article or the scope isn't the reader's (or they
// are signed out); throws when the API can't say, and ReaderRoute hands that to the browser to read again.
export async function getItem(cookieHeader: string, path: string): Promise<ItemResponse | null> {
    const res = await apiGet(path, cookieHeader);

    if (res.status === 404 || res.status === 401)
        return null;

    if (!res.ok)
        throw new Error(`Item read failed with status ${res.status}`);

    return (await res.json()) as ItemResponse;
}

// A GET with the reader's cookie (when given) that gives up after 5 seconds; no answer at all rejects.
function apiGet(path: string, cookieHeader?: string): Promise<Response> {
    return fetch(`${API_URL}${path}`, {
        headers: cookieHeader === undefined ? undefined : { cookie: cookieHeader },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
}

// The answer's body, or null when there is none to read: an error answer, no answer, or a body that isn't JSON.
async function readOrNull<T>(path: string, cookieHeader?: string): Promise<T | null> {
    try {
        const res = await apiGet(path, cookieHeader);

        return res.ok ? ((await res.json()) as T) : null;
    } catch {
        return null;
    }
}
