/**
 * Works through a queue a few jobs at a time. A job that fails doesn't stop the others.
 *
 * @param queue - The jobs, taken from the front.
 * @param options - How many jobs run at once, and a check made before each job: once true, no other job starts.
 * @param work - Does one job.
 * @returns `left`: the jobs never started, in order; `failures`: what the failed ones threw.
 */
export async function runWorkers<Job>(
    queue: readonly Job[],
    { concurrency, shouldStop }: { concurrency: number; shouldStop: () => boolean },
    work: (job: Job) => Promise<void>,
): Promise<{ left: Job[]; failures: unknown[] }> {
    const left = [...queue];
    const failures: unknown[] = [];

    /** One worker: takes jobs until none are left or it should stop. */
    async function takeJobs() {
        while (left.length > 0 && !shouldStop()) {
            const job = left.shift() as Job;

            try {
                await work(job);
            } catch (err) {
                failures.push(err);
            }
        }
    }

    await Promise.all(Array.from({ length: concurrency }, takeJobs));

    return { left, failures };
}
