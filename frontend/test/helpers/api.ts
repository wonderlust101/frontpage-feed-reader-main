// A programmable stand-in for the API: each test says what every request answers, in order, and reads back what was
// sent. A request nobody answered fails loudly, so a test can't pass by accident on an unplanned call.

export interface StubAnswer {
    status?: number;
    body?: unknown;
    // Resolves the answer only when the test calls release(), to hold a request in flight.
    held?: boolean;
    networkError?: boolean;
    headers?: Record<string, string>;
}

export interface StubRequest {
    method: string;
    path: string;
    body: unknown;
    // The Cookie header the request carried, as the server's reads forward the reader's.
    cookie: string | null;
}

export interface ApiStub {
    requests: StubRequest[];
    // Each request's query, in the same order, without the question mark: `path` leaves it out.
    queries: string[];
    answer: (method: string, path: string | RegExp, ...answers: StubAnswer[]) => void;
    // Lets the held requests answer: all of them, or only those to `path`.
    release: (path?: string) => void;
    // Lets only the held request that has waited longest answer.
    releaseNext: () => void;
    // Puts fetch back, and fails the test if anything asked for a request nobody planned (apiRequest would otherwise
    // turn it into a quiet status-0 failure).
    restore: () => void;
}

interface Route {
    method: string;
    path: string | RegExp;
    answers: StubAnswer[];
}

export function stubApi(): ApiStub {
    const original = globalThis.fetch;
    const routes: Route[] = [];
    const requests: StubRequest[] = [];
    const queries: string[] = [];
    let held: { path: string; resolve: () => void }[] = [];
    const unanswered: string[] = [];

    async function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
        const url = new URL(String(input), 'http://api.test');
        const path = url.pathname.slice(url.pathname.indexOf('/api/'));
        const method = init?.method ?? 'GET';
        const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;

        queries.push(url.search.slice(1));
        requests.push({ method, path, body, cookie: new Headers(init?.headers).get('cookie') });

        const route = routes.find((entry) => entry.method === method && (typeof entry.path === 'string' ? entry.path === path : entry.path.test(path)) && entry.answers.length > 0);
        const answer = route?.answers.shift();

        if (!answer) {
            unanswered.push(`${method} ${path}`);

            throw new Error(`Unanswered request: ${method} ${path}`);
        }

        if (answer.held)
            await new Promise<void>((resolve) => held.push({ path, resolve }));

        if (init?.signal?.aborted)
            throw new DOMException('Aborted', 'AbortError');

        if (answer.networkError)
            throw new TypeError('Failed to fetch');

        const status = answer.status ?? 200;

        return new Response(status === 204 ? null : JSON.stringify(answer.body ?? {}), { status, headers: { 'Content-Type': 'application/json', ...answer.headers } });
    }

    globalThis.fetch = fakeFetch as typeof fetch;

    return {
        requests,
        queries,
        answer: (method, path, ...answers) => routes.push({ method, path, answers }),
        release: (path) => {
            const waiting = held.filter((entry) => path === undefined || entry.path === path);

            held = held.filter((entry) => !waiting.includes(entry));
            waiting.forEach((entry) => entry.resolve());
        },
        releaseNext: () => held.shift()?.resolve(),
        restore: () => {
            globalThis.fetch = original;

            if (unanswered.length > 0)
                throw new Error(`Requests nobody planned: ${unanswered.join(', ')}`);
        },
    };
}
