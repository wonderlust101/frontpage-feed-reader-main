import { afterAll, afterEach, beforeAll, describe, expect, mock, spyOn, test } from 'bun:test';
import type { HealthResponse } from '@frontpage/shared';
import { logger } from '../../../src/config/logger';
import { startTestApp, type TestApp } from '../../helpers/test-app';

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

describe('GET /api/health', () => {
    test('reports the API as ok and the database as connected', async () => {
        const res = await fetch(`${server.url}/api/health`);

        expect(res.status).toBe(200);
        expect(res.headers.get('content-type')).toContain('application/json');
        expect((await res.json()) as HealthResponse).toEqual({ api: 'ok', database: 'connected' });
    });

    test("answers 503 when the database fails, without exposing the driver's message, which it logs instead", async () => {
        const driverMessage = 'password authentication failed for user "frontpage_owner" at db.internal:5432';
        const query = spyOn(server.db, 'execute').mockRejectedValue(new Error('Failed query: select 1', { cause: new Error(driverMessage) }));
        const logged = spyOn(logger, 'error');

        const res = await fetch(`${server.url}/api/health`);
        const body = await res.text();

        expect(query).toHaveBeenCalled();
        expect(res.status).toBe(503);
        expect(JSON.parse(body) as HealthResponse).toEqual({ api: 'ok', database: 'error' });
        expect(body).not.toContain('frontpage_owner');
        expect(logged).toHaveBeenCalledWith({ error: expect.stringContaining(`Error: ${driverMessage}`) }, 'Health check: database error');
    });
});
