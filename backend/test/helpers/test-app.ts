import { createApp } from '../../src/app';
import type { Database } from '../../src/db';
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
    get: (path: string) => Promise<Response>;
    send: (method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown, signal?: AbortSignal) => Promise<Response>;
}

/** The site's origin: test/setup.ts sets WEB_ORIGIN to it, and Better Auth refuses sign-ups from any other. */
export const SITE_ORIGIN = 'http://localhost:3000';

const PASSWORD = 'correct horse battery staple';

/**
 * Starts the real API (createApp) on a random port, with its own in-memory database and emails discarded. Call
 * `close()` in afterAll.
 *
 * @returns Its URL, its database, and `close`.
 */
export async function startTestApp(): Promise<TestApp> {
    const testDb = await createTestDb();
    const server = await startTestServer(createApp({ db: testDb.db, auth: createAuth(testDb.db, async () => {}) }));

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
export async function signUp(baseUrl: string, email = `${crypto.randomUUID()}@example.com`): Promise<ApiClient> {
    const res = await fetch(`${baseUrl}/api/auth/sign-up/email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: SITE_ORIGIN },
        body: JSON.stringify({ email, password: PASSWORD, name: 'Ada' }),
    });

    if (!res.ok)
        throw new Error(`Sign-up answered ${res.status}: ${await res.text()}`);

    const { user } = (await res.json()) as { user: { id: string } };
    const cookie = res.headers
        .getSetCookie()
        .map((setCookie) => setCookie.split(';')[0])
        .join('; ');
    const headers = { Cookie: cookie, Origin: SITE_ORIGIN };

    return {
        userId: user.id,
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
