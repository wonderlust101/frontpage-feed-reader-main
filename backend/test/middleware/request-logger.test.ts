// requestLogger: an id per request (X-Request-Id), one access line when the response closes, and toLogPath, which keeps
// query strings and the reset token out of logged paths.

import { afterAll, afterEach, beforeAll, describe, expect, mock, spyOn, test } from 'bun:test';
import { EventEmitter } from 'node:events';
import type { Request, Response } from 'express';
import { logger } from '../../src/config/logger';
import { requestLogger, toLogPath } from '../../src/middleware/request-logger';
import { signUp, startTestApp, type TestApp } from '../helpers/test-app';

type LogSpy = ReturnType<typeof spyOn<typeof logger, 'info'>>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const WAIT_STEPS = 100;

let server: TestApp;

beforeAll(async () => {
    server = await startTestApp();
});

afterAll(async () => {
    await server.close();
});

afterEach(() => {
    mock.restore();
});

// The fields of the access line logged for `path`; the line is written on the response's close, just after the client
// has its answer, so this waits for it.
async function accessLine(spy: LogSpy, path: string): Promise<Record<string, unknown>> {
    for (let step = 0; step < WAIT_STEPS; step++) {
        const call = spy.mock.calls.find(([fields]) => (fields as { path?: string }).path === path);

        if (call)
            return call[0] as Record<string, unknown>;

        await Bun.sleep(5);
    }

    throw new Error(`No access line for ${path}`);
}

describe('toLogPath', () => {
    test('drops the query string', () => {
        expect(toLogPath('/api/fetch?url=https://x.test/f?token=s3cret')).toBe('/api/fetch');
        expect(toLogPath('/api/items')).toBe('/api/items');
    });

    test('replaces a reset token, whatever the case and query', () => {
        expect(toLogPath('/api/auth/reset-password/abc123?callbackURL=%2Freset')).toBe('/api/auth/reset-password/:token');
        expect(toLogPath('/API/AUTH/RESET-PASSWORD/abc123')).toBe('/API/AUTH/RESET-PASSWORD/:token');
    });

    test('keeps percent-encoding, so a path cannot forge a second log line', () => {
        expect(toLogPath('/api/x%0A%7B%22level%22%7D')).toBe('/api/x%0A%7B%22level%22%7D');
    });
});

describe('requestLogger', () => {
    test('sets X-Request-Id and logs the same id', async () => {
        const info = spyOn(logger, 'info');
        const res = await fetch(`${server.url}/api/health`);
        const requestId = res.headers.get('x-request-id');

        expect(requestId).toMatch(UUID_PATTERN);
        expect(await accessLine(info, '/api/health')).toMatchObject({ requestId, method: 'GET', status: 200 });
    });

    test('ignores an X-Request-Id the client sends', async () => {
        const info = spyOn(logger, 'info');
        const res = await fetch(`${server.url}/api/health`, { headers: { 'X-Request-Id': 'fake' } });

        expect(res.headers.get('x-request-id')).toMatch(UUID_PATTERN);
        expect((await accessLine(info, '/api/health')).requestId).not.toBe('fake');
    });

    test('logs the path without its query string', async () => {
        const info = spyOn(logger, 'info');

        await fetch(`${server.url}/api/fetch?url=${encodeURIComponent('https://x.test/feed?token=s3cret')}`);

        const fields = await accessLine(info, '/api/fetch');

        expect(fields.status).toBe(401);
        expect(JSON.stringify(fields)).not.toContain('s3cret');
    });

    test('logs the reader id when the route loaded a session, and none when signed out', async () => {
        const info = spyOn(logger, 'info');
        const reader = await signUp(server.url);

        await reader.get('/api/categories');
        expect(await accessLine(info, '/api/categories')).toMatchObject({ userId: reader.userId, status: 200 });

        info.mockClear();
        await fetch(`${server.url}/api/categories`);
        expect(await accessLine(info, '/api/categories')).not.toHaveProperty('userId');
    });

    test('logs a reset link with :token in place of the token', async () => {
        const info = spyOn(logger, 'info');

        await fetch(`${server.url}/api/auth/reset-password/abc123`, { redirect: 'manual' });

        expect(JSON.stringify(await accessLine(info, '/api/auth/reset-password/:token'))).not.toContain('abc123');
    });

    test('logs image requests at debug only', async () => {
        const info = spyOn(logger, 'info');
        const debug = spyOn(logger, 'debug');

        await fetch(`${server.url}/api/images/full?url=x&sig=y`);

        expect(await accessLine(debug as unknown as LogSpy, '/api/images/full')).toMatchObject({ method: 'GET' });
        expect(info.mock.calls.some(([fields]) => (fields as { path?: string }).path === '/api/images/full')).toBe(false);
    });

    test('logs once, marked aborted, when the client hangs up before the response finished', () => {
        const info = spyOn(logger, 'info');
        const req = { method: 'GET', originalUrl: '/api/items' } as Request;
        const res = Object.assign(new EventEmitter(), { statusCode: 200, writableFinished: false, locals: {}, setHeader: () => {} }) as unknown as Response;
        const next = mock(() => {});

        requestLogger(req, res, next);
        res.emit('close');

        expect(next).toHaveBeenCalledTimes(1);
        expect(info).toHaveBeenCalledTimes(1);
        expect(info.mock.calls[0]?.[0]).toMatchObject({ path: '/api/items', aborted: true });
    });
});
