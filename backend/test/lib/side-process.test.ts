import { afterEach, describe, expect, test } from 'bun:test';
import { connect, createServer, type AddressInfo } from 'node:net';
import { createSideProcess, SideProcessStoppedError } from '../../src/lib/side-process';
import type { TestJob } from '../helpers/side-process-jobs';

const SCRIPT = new URL('../helpers/side-process-jobs.ts', import.meta.url);

const started: { stop: () => void }[] = [];

// A side process that is stopped after its test.
function side(options: Partial<Parameters<typeof createSideProcess>[1]> = {}) {
    const created = createSideProcess<TestJob, unknown>(SCRIPT, { limitMs: 5_000, ...options });

    started.push(created);

    return created;
}

afterEach(() => {
    started.splice(0).forEach((created) => created.stop());
});

// Whether a process with this id is there.
function isRunning(pid: number): boolean {
    try {
        return process.kill(pid, 0);
    } catch {
        return false;
    }
}

describe('createSideProcess', () => {
    test('answers with what the job returned, bytes, dates and maps included', async () => {
        const value = { bytes: new Uint8Array(3_000_000).fill(7), at: new Date(0), sizes: new Map([['a', { width: 1 }]]), blocks: new Set(['x']), side: Infinity, none: null };

        expect(await side().run({ echo: value })).toEqual(value);
    });

    test('has the settings of this process as they are now', async () => {
        process.env.SIDE_PROCESS_TEST = 'set after the start';

        try {
            expect(await side().run({ setting: 'SIDE_PROCESS_TEST' })).toBe('set after the start');
        } finally {
            delete process.env.SIDE_PROCESS_TEST;
        }
    });

    test('gives each of many jobs asked at once its own answer', async () => {
        const { run } = side();

        expect(await Promise.all(Array.from({ length: 20 }, (_, index) => run({ echo: index })))).toEqual(Array.from({ length: 20 }, (_, index) => index));
    });

    test('runs its jobs elsewhere, in one process kept for the next', async () => {
        const { run } = side();
        const pid = await run({ pid: true });

        expect(pid).not.toBe(process.pid);
        expect(await run({ pid: true })).toBe(pid);
    });

    test('a job that throws gives its error, and the process goes on', async () => {
        const { run } = side();
        const pid = await run({ pid: true });
        const err = await run({ fail: 'no such thing' }).catch((thrown: unknown) => thrown);

        expect(err).toBeInstanceOf(Error);
        expect(err).toMatchObject({ message: 'no such thing', stack: expect.stringContaining('side-process-jobs') });
        expect(err).not.toBeInstanceOf(SideProcessStoppedError);
        expect(await run({ pid: true })).toBe(pid);
    });

    test('stops a job past its time, while this process goes on, and the next job gets a new process', async () => {
        const { run } = side({ limitMs: 300 });
        const pid = (await run({ pid: true })) as number;
        let ticks = 0;
        const clock = setInterval(() => ticks++, 10);
        const stuck = run({ spin: true });
        const next = run({ echo: 'next' });

        await expect(stuck).rejects.toBeInstanceOf(SideProcessStoppedError);
        clearInterval(clock);

        expect(ticks).toBeGreaterThan(5);
        expect(await next).toBe('next');
        expect(isRunning(pid)).toBe(false);
    });

    // The answer waits unread while this process is busy with a request, and the job's time runs out before it is read.
    test('an answer that comes as its job is stopped never goes to the next job', async () => {
        const { run } = side({ limitMs: 200 });
        const server = createServer((socket) => {
            socket.on('data', () => Bun.sleepSync(120));
        });

        await new Promise<void>((resolve) => {
            server.listen(0, '127.0.0.1', resolve);
        });

        const request = connect((server.address() as AddressInfo).port, '127.0.0.1');

        try {
            for (let round = 0; round < 5; round++) {
                await run({ echo: 'warm' });

                const stopped = run({ echo: 'first', afterMs: 170 }).catch(() => 'stopped');
                const next = run({ echo: 'second' });

                await Bun.sleep(130);
                request.write('x');

                expect(await stopped).toBeOneOf(['first', 'stopped']);
                expect(await next).toBe('second');
            }
        } finally {
            request.destroy();
            server.close();
        }
    });

    test.skipIf(process.platform !== 'linux')('stops a job that takes too much memory', async () => {
        const { run } = side({ maxMemoryMb: 400 });

        await expect(run({ fill: true })).rejects.toBeInstanceOf(SideProcessStoppedError);
        expect(await run({ echo: 'next' })).toBe('next');
    });

    test('a process that ends by itself fails its job only, as an error of ours', async () => {
        const { run } = side();
        const err = await run({ exit: 3 }).catch((thrown: unknown) => thrown);

        expect(err).toBeInstanceOf(Error);
        expect(err).not.toBeInstanceOf(SideProcessStoppedError);
        expect(await run({ echo: 'next' })).toBe('next');
    });

    test('ends the process once nothing has been asked for a while', async () => {
        const { run } = side({ idleMs: 50 });
        const pid = (await run({ pid: true })) as number;

        for (let waited = 0; isRunning(pid) && waited < 3_000; waited += 20)
            await Bun.sleep(20);

        expect(isRunning(pid)).toBe(false);
        expect(await run({ echo: 'again' })).toBe('again');
    });

    test('a Ctrl+C or a deploy, which reach both processes, leave the job to finish', async () => {
        const { run } = side();
        const pid = (await run({ pid: true })) as number;

        process.kill(pid, 'SIGINT');
        process.kill(pid, 'SIGTERM');
        await Bun.sleep(50);

        expect(await run({ pid: true })).toBe(pid);
    });
});
