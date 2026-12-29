// perUserRateLimit and perIpRateLimit on a tiny Express app whose fake auth reads the user id from an `X-User` header:
// the limit, the 429 body and its Retry-After / X-Retry-After, separate counters per user, the window resetting, and
// which answers are free.

import { afterAll, afterEach, beforeAll, describe, expect, setSystemTime, test } from 'bun:test';
import express, { type Response as ServerResponse } from 'express';
import { errorHandler } from '../../src/middleware/error-handler';
import { perIpRateLimit, perUserRateLimit } from '../../src/middleware/rate-limit';
import type { AuthSession } from '../../src/modules/auth/auth.types';
import { startTestServer } from '../helpers/test-server';

const LIMIT = 2;
const WINDOW_MS = 300;
const LONG_WINDOW_MS = 60_000;

let server: Awaited<ReturnType<typeof startTestServer>>;
// Given the response of a request to /held when it arrives: the route itself never answers.
let onArrival: (res: ServerResponse) => void = () => {};

beforeAll(async () => {
    const app = express();

    app.use((req, res, next) => {
        res.locals.auth = { user: { id: req.get('x-user') } } as unknown as AuthSession;
        next();
    });
    app.get('/limited', perUserRateLimit({ limit: LIMIT, windowMs: WINDOW_MS, message: 'Slow down' }), (_req, res) => {
        res.sendStatus(204);
    });

    const refundable = perUserRateLimit({ limit: LIMIT, windowMs: LONG_WINDOW_MS, message: 'Slow down', isFree: (res) => res.statusCode === 409 });

    app.get('/answer/:status', refundable, (req, res) => {
        res.sendStatus(Number(req.params.status));
    });
    app.get('/held', refundable, (_req, res) => onArrival(res));
    app.get('/per-ip', perIpRateLimit({ limit: LIMIT, windowMs: 60_000, message: 'Too many images' }), (_req, res) => {
        res.sendStatus(204);
    });
    app.use(errorHandler);

    server = await startTestServer(app);
});

afterEach(() => {
    setSystemTime();
});

afterAll(async () => {
    await server.close();
});

// One request to the limited route as `user`.
function hit(user: string) {
    return fetch(`${server.url}/limited`, { headers: { 'X-User': user } });
}

describe('perUserRateLimit', () => {
    test('allows `limit` requests, then answers 429 rate_limited with Retry-After and X-Retry-After in seconds', async () => {
        expect((await hit('ada')).status).toBe(204);
        expect((await hit('ada')).status).toBe(204);

        const limited = await hit('ada');

        expect(limited.status).toBe(429);
        expect(await limited.json()).toEqual({ error: { code: 'rate_limited', message: 'Slow down', retryable: true } });
        expect(Number(limited.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
        expect(limited.headers.get('X-Retry-After')).toBe(limited.headers.get('Retry-After'));
    });

    test('sends no RateLimit-* headers (CORS exposes only the retry headers)', async () => {
        const res = await hit('grace');

        expect(res.headers.get('RateLimit')).toBeNull();
        expect(res.headers.get('X-RateLimit-Limit')).toBeNull();
    });

    test("one user's limit doesn't affect another", async () => {
        for (let i = 0; i < LIMIT; i++)
            await hit('alan');

        expect((await hit('alan')).status).toBe(429);
        expect((await hit('barbara')).status).toBe(204);
    });

    test('allows requests again once the window has passed', async () => {
        for (let i = 0; i < LIMIT; i++)
            await hit('linus');

        expect((await hit('linus')).status).toBe(429);

        await Bun.sleep(WINDOW_MS + 100);
        expect((await hit('linus')).status).toBe(204);
    });
});

describe('perUserRateLimit with free answers', () => {
    const answer = async (user: string, status: number) => (await fetch(`${server.url}/answer/${status}`, { headers: { 'X-User': user } })).status;

    test('a free answer uses up nothing, and the others count', async () => {
        const statuses: number[] = [];

        for (const status of [409, 409, 409, 204, 204, 204])
            statuses.push(await answer('edsger', status));

        expect(statuses).toEqual([409, 409, 409, 204, 204, 429]);
    });

    test('leaving before the answer still counts: the work may have been done', async () => {
        for (let i = 0; i < LIMIT; i++) {
            const leave = new AbortController();
            const left = new Promise<void>((resolve) => {
                onArrival = (res) => {
                    res.on('close', resolve);
                    leave.abort();
                };
            });

            await expect(fetch(`${server.url}/held`, { headers: { 'X-User': 'niklaus' }, signal: leave.signal })).rejects.toThrow();
            await left;
        }

        expect(await answer('niklaus', 204)).toBe(429);
    });

    test('a request counted in one window and refused in the next gives no try back in the new one', async () => {
        const arrived = new Promise<ServerResponse>((resolve) => (onArrival = resolve));
        const held = fetch(`${server.url}/held`, { headers: { 'X-User': 'tony' } });
        const res = await arrived;

        setSystemTime(new Date(Date.now() + LONG_WINDOW_MS + 1));
        expect(await answer('tony', 204)).toBe(204);

        res.sendStatus(409);
        expect((await held).status).toBe(409);

        expect([await answer('tony', 204), await answer('tony', 204)]).toEqual([204, 429]);
    });
});

describe('perIpRateLimit', () => {
    test('answers 429 rate_limited with Retry-After past its limit, without a sign-in', async () => {
        expect((await fetch(`${server.url}/per-ip`)).status).toBe(204);
        expect((await fetch(`${server.url}/per-ip`)).status).toBe(204);

        const limited = await fetch(`${server.url}/per-ip`);

        expect(limited.status).toBe(429);
        expect(await limited.json()).toEqual({ error: { code: 'rate_limited', message: 'Too many images', retryable: true } });
        expect(Number(limited.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    });

    test('counts visitors by X-Real-IP, which Railway sets: one visitor over the limit stops nobody else', async () => {
        const visit = async (ip: string) => (await fetch(`${server.url}/per-ip`, { headers: { 'X-Real-IP': ip, 'X-Forwarded-For': '100.64.0.7' } })).status;

        expect([await visit('203.0.113.1'), await visit('203.0.113.1'), await visit('203.0.113.1')]).toEqual([204, 204, 429]);
        expect(await visit('203.0.113.2')).toBe(204);
    });

    test('one IPv6 network counts as one visitor, however many addresses it uses', async () => {
        const visit = async (ip: string) => (await fetch(`${server.url}/per-ip`, { headers: { 'X-Real-IP': ip } })).status;

        expect([await visit('2001:db8:1:1::1'), await visit('2001:db8:1:1::2'), await visit('2001:db8:1:1::3')]).toEqual([204, 204, 429]);
        expect(await visit('2001:db8:2:1::1')).toBe(204);
    });
});
