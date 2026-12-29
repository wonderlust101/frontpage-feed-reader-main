import type { Express } from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

/**
 * Starts an Express app on a random free port. Call `close()` in afterAll so the test process can exit; for the real
 * API, use startTestApp() (test-app.ts).
 *
 * @param app - The app.
 * @returns Its URL, and `close`.
 */
export async function startTestServer(app: Express) {
    const server: Server = await new Promise((resolve) => {
        const listening = app.listen(0, () => resolve(listening));
    });
    const { port } = server.address() as AddressInfo;

    return {
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise<void>((resolve) => server.close(() => resolve())),
    };
}
