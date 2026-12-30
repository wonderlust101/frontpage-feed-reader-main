/**
 * How long something takes at its quickest, in milliseconds: a busy computer can hold up one run, rarely all five, while
 * code that became slow is slow every time.
 *
 * @param run - What to time.
 * @returns The quickest of five runs.
 */
export function quickestMs(run: () => void): number {
    const times = Array.from({ length: 5 }, () => {
        const started = performance.now();

        run();

        return performance.now() - started;
    });

    return Math.min(...times);
}
