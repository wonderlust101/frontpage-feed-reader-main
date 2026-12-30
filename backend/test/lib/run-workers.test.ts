// runWorkers: a queue worked through a few jobs at a time, where a failure or a stop never loses a job.

import { describe, expect, test } from 'bun:test';
import { runWorkers } from '../../src/lib/run-workers';

const never = () => false;

describe('runWorkers', () => {
    test('does every job once, never more than `concurrency` at a time', async () => {
        const done: number[] = [];
        let active = 0;
        let most = 0;

        const result = await runWorkers([1, 2, 3, 4, 5], { concurrency: 2, shouldStop: never }, async (job) => {
            active += 1;
            most = Math.max(most, active);
            await Promise.resolve();
            active -= 1;
            done.push(job);
        });

        expect(done.sort()).toEqual([1, 2, 3, 4, 5]);
        expect(most).toBe(2);
        expect(result).toEqual({ left: [], failures: [] });
    });

    test('a job that fails is reported, and the others still run', async () => {
        const done: string[] = [];
        const broken = new Error('b broke');

        const { left, failures } = await runWorkers(['a', 'b', 'c'], { concurrency: 1, shouldStop: never }, async (job) => {
            if (job === 'b')
                throw broken;

            done.push(job);
        });

        expect(done).toEqual(['a', 'c']);
        expect(failures).toEqual([broken]);
        expect(left).toEqual([]);
    });

    test('told to stop, it finishes what it started and hands back the jobs it never took', async () => {
        const queue = ['a', 'b', 'c', 'd'];
        const done: string[] = [];

        const { left } = await runWorkers(queue, { concurrency: 2, shouldStop: () => done.length >= 1 }, async (job) => {
            await Promise.resolve();
            done.push(job);
        });

        expect(done).toEqual(['a', 'b']);
        expect(left).toEqual(['c', 'd']);
        expect(queue).toEqual(['a', 'b', 'c', 'd']);
    });
});
