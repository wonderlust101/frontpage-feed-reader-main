import { describe, expect, test } from 'bun:test';
import { inTurn } from '@/lib/in-turn';

// A task that ends only when the test says so.
function held() {
    let finish: () => void = () => {};
    const done = new Promise<void>((resolve) => {
        finish = resolve;
    });

    return { done, finish };
}

describe('inTurn', () => {
    test('a task with the same key starts only once the one before it has ended', async () => {
        const first = held();
        const started: string[] = [];

        const one = inTurn('a', async () => {
            started.push('one');
            await first.done;
        });
        const two = inTurn('a', async () => {
            started.push('two');
        });

        await Promise.resolve();
        expect(started).toEqual(['one']);

        first.finish();
        await Promise.all([one, two]);
        expect(started).toEqual(['one', 'two']);
    });

    test('a task that failed still lets the next one run, and its caller gets the error', async () => {
        const failed = inTurn('b', async () => {
            throw new Error('lost');
        });
        const next = inTurn('b', async () => 'ran');

        await expect(failed).rejects.toThrow('lost');
        expect(await next).toBe('ran');
    });

    test('tasks with other keys run alongside', async () => {
        const first = held();
        const started: string[] = [];

        const one = inTurn('c', async () => {
            started.push('c');
            await first.done;
        });
        const other = inTurn('d', async () => {
            started.push('d');
        });

        await other;
        expect(started).toEqual(['c', 'd']);

        first.finish();
        await one;
    });
});
