import { describe, expect, test } from 'bun:test';
import { ServiceUnavailableError } from '../../../src/errors';
import { createWorkLimiter } from '../../../src/lib/images/work-limiter';

// A job that stays active until `release()` is called.
function heldJob(onStart: () => void = () => {}) {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
        release = resolve;
    });
    const job = async (): Promise<string> => {
        onStart();
        await gate;

        return 'done';
    };

    return { job, release };
}

const tick = (ms = 0): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

describe('createWorkLimiter', () => {
    test('runs at most maxActive jobs at once', async () => {
        const limiter = createWorkLimiter({ maxActive: 2, maxWaiting: 10, maxWaitMs: 1000 });
        let active = 0;
        const held = Array.from({ length: 5 }, () => heldJob(() => active++));
        const runs = held.map(({ job }) => limiter.run(job));

        await tick();
        expect(active).toBe(2);

        held[0]?.release();
        await tick();
        expect(active).toBe(3);

        for (const { release } of held)
            release();

        expect(await Promise.all(runs)).toEqual(Array(5).fill('done'));
    });

    test('refuses past maxWaiting with busy', async () => {
        const limiter = createWorkLimiter({ maxActive: 1, maxWaiting: 1, maxWaitMs: 1000 });
        const first = heldJob();
        const running = limiter.run(first.job);
        const waiting = limiter.run(async () => 'second');

        const refused = await limiter.run(async () => 'third').catch((err: unknown) => err);

        expect(refused).toBeInstanceOf(ServiceUnavailableError);
        expect(refused).toMatchObject({ status: 503, code: 'busy', retryAfterSeconds: 1 });

        first.release();
        await running;
        expect(await waiting).toBe('second');
    });

    test('a failing job frees its slot', async () => {
        const limiter = createWorkLimiter({ maxActive: 1, maxWaiting: 1, maxWaitMs: 1000 });
        const failing = limiter.run(async () => {
            throw new Error('boom');
        });
        const next = limiter.run(async () => 'ok');

        await expect(failing).rejects.toThrow('boom');
        expect(await next).toBe('ok');
    });

    test('a job that waits past maxWaitMs is refused and never runs', async () => {
        const limiter = createWorkLimiter({ maxActive: 1, maxWaiting: 5, maxWaitMs: 50 });
        const first = heldJob();
        const running = limiter.run(first.job);
        let started = false;
        const waiting = limiter.run(async () => {
            started = true;

            return 'late';
        });

        await expect(waiting).rejects.toMatchObject({ status: 503, code: 'busy', retryAfterSeconds: 1 });
        await tick(100);
        first.release();
        await running;
        await tick();

        expect(started).toBe(false);
    });

    test('starts waiting jobs in order', async () => {
        const limiter = createWorkLimiter({ maxActive: 1, maxWaiting: 5, maxWaitMs: 1000 });
        const order: number[] = [];
        const first = heldJob();
        const runs = [limiter.run(first.job)];

        for (const n of [1, 2, 3])
            runs.push(limiter.run(async () => {
                order.push(n);

                return 'x';
            }));

        first.release();
        await Promise.all(runs);

        expect(order).toEqual([1, 2, 3]);
    });
});
