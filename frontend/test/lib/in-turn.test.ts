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

    // The first one's end must not clear the queue for a third while the second still runs.
    test('three with the same key take their turns too, the last asked for once the first has ended', async () => {
        const second = held();
        const started: string[] = [];

        const one = inTurn('g', async () => void started.push('one'));
        const two = inTurn('g', async () => {
            started.push('two');
            await second.done;
        });

        await one;

        const three = inTurn('g', async () => void started.push('three'));

        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(started).toEqual(['one', 'two']);

        second.finish();
        await Promise.all([two, three]);
        expect(started).toEqual(['one', 'two', 'three']);
    });

    test('a task that failed still lets the next one run, and its caller gets the error', async () => {
        const failed = inTurn('b', async () => {
            throw new Error('lost');
        });
        const next = inTurn('b', async () => 'ran');

        await expect(failed).rejects.toThrow('lost');
        expect(await next).toBe('ran');
    });

    test('a task with several keys waits for each of them, and what shares any of them waits for it', async () => {
        const first = held();
        const many = held();
        const started: string[] = [];

        const one = inTurn('e', async () => {
            started.push('e');
            await first.done;
        });
        const both = inTurn(['e', 'f'], async () => {
            started.push('e and f');
            await many.done;
        });
        const last = inTurn('f', async () => {
            started.push('f');
        });

        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(started).toEqual(['e']);

        first.finish();
        await one;
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(started).toEqual(['e', 'e and f']);

        many.finish();
        await Promise.all([both, last]);
        expect(started).toEqual(['e', 'e and f', 'f']);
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
