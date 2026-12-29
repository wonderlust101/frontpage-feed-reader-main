// server.ts in a process of its own: what it does when it can't start.

import { expect, test } from 'bun:test';

test('a port that is taken ends the process with an error, instead of one that runs without answering', async () => {
    const taken = Bun.serve({ port: 0, fetch: () => new Response('mine') });

    try {
        const child = Bun.spawn([process.execPath, '--no-env-file', 'src/server.ts'], {
            cwd: `${import.meta.dir}/..`,
            // Nothing listens there: the database is only checked once the server is up.
            env: { PATH: process.env.PATH, NODE_ENV: 'development', PORT: String(taken.port), DATABASE_URL: 'postgres://reader@127.0.0.1:1/none' },
            stdout: 'pipe',
            stderr: 'pipe',
        });
        const code = await Promise.race([child.exited, Bun.sleep(8_000)]);
        const output = code === undefined ? '' : await new Response(child.stdout).text();

        child.kill();
        expect(code).toBe(1);
        expect(output).toContain('EADDRINUSE');
        expect(output).not.toContain('API listening');
    } finally {
        await taken.stop(true);
    }
}, 15_000);
