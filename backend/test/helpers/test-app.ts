import { createApp } from '../../src/app';
import type { Database } from '../../src/db';
import type { Email } from '../../src/lib/email';
import { createAuth } from '../../src/modules/auth/auth.service';
import { createTestDb } from './test-db';
import { startTestServer } from './test-server';

export interface TestApp {
    url: string;
    db: Database;
    close: () => Promise<void>;
}

/** What a signed-in reader's browser sends: their session cookie, and the site's Origin. */
export interface ApiClient {
    userId: string;
    /** For a request the other two can't make. */
    cookie: string;
    get: (path: string) => Promise<Response>;
    send: (method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown, signal?: AbortSignal) => Promise<Response>;
}

/** The site's origin: test/setup.ts sets WEB_ORIGIN to it, and Better Auth refuses sign-ups from any other. */
export const SITE_ORIGIN = 'http://localhost:3000';

const PASSWORD = 'correct horse battery staple';

let visitors = 0;

/**
 * An IP address nobody else in the file has, for a request's `X-Real-IP`: one address makes 10 accounts an hour.
 *
 * @returns The address.
 */
export function newVisitor(): string {
    visitors += 1;

    return `10.0.${visitors >> 8}.${visitors & 255}`;
}

/**
 * Starts the real API (createApp) on a random port, with its own in-memory database. Call `close()` in afterAll.
 *
 * @param send - Given each auth email; by default they are discarded.
 * @returns Its URL, its database, and `close`.
 */
export async function startTestApp(send: (email: Email) => Promise<void> = async () => {}): Promise<TestApp> {
    const testDb = await createTestDb();
    const server = await startTestServer(createApp({ db: testDb.db, auth: createAuth(testDb.db, send) }));

    return {
        url: server.url,
        db: testDb.db,
        close: async () => {
            await server.close();
            await testDb.close();
        },
    };
}

/**
 * Signs up a new reader through /api/auth (no email check is needed to sign in).
 *
 * @param baseUrl - The API's URL.
 * @param email - Their email; a fresh one by default.
 * @returns A client that sends their session cookie and the site's Origin.
 * @throws {Error} When sign-up doesn't answer 200.
 */
export function signUp(baseUrl: string, email = `${crypto.randomUUID()}@example.com`): Promise<ApiClient> {
    return startSession(baseUrl, 'sign-up', { email, password: PASSWORD, name: 'Ada' }, { 'X-Real-IP': newVisitor() });
}

/**
 * Signs in a reader that {@link signUp} made, as another browser would.
 *
 * @param baseUrl - The API's URL.
 * @param email - Their email.
 * @param userAgent - What the browser calls itself.
 * @returns A client with a session of its own.
 * @throws {Error} When sign-in doesn't answer 200.
 */
export function signIn(baseUrl: string, email: string, userAgent: string): Promise<ApiClient> {
    return startSession(baseUrl, 'sign-in', { email, password: PASSWORD }, { 'User-Agent': userAgent });
}

/**
 * Signs up or in, and keeps the cookie.
 *
 * @param baseUrl - The API's URL.
 * @param action - Which of the two.
 * @param body - What the form sends.
 * @param extraHeaders - More headers for this one request.
 * @returns A client that sends the new session's cookie.
 */
async function startSession(baseUrl: string, action: 'sign-up' | 'sign-in', body: Record<string, string>, extraHeaders: Record<string, string> = {}): Promise<ApiClient> {
    const res = await fetch(`${baseUrl}/api/auth/${action}/email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: SITE_ORIGIN, ...extraHeaders },
        body: JSON.stringify(body),
    });

    if (!res.ok)
        throw new Error(`${action} answered ${res.status}: ${await res.text()}`);

    const { user } = (await res.json()) as { user: { id: string } };
    const cookie = res.headers
        .getSetCookie()
        .map((setCookie) => setCookie.split(';')[0])
        .join('; ');
    const headers = { Cookie: cookie, Origin: SITE_ORIGIN };

    return {
        userId: user.id,
        cookie,
        get: (path) => fetch(`${baseUrl}${path}`, { headers }),
        send: (method, path, body, signal) =>
            fetch(`${baseUrl}${path}`, {
                method,
                headers: { ...headers, 'Content-Type': 'application/json' },
                body: body === undefined ? undefined : JSON.stringify(body),
                signal,
            }),
    };
}
