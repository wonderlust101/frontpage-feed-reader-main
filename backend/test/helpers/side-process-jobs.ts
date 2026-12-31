// What side-process.test.ts runs in the other process: one job of each kind that can go wrong, and one that can't.

import { answerJobs } from '../../src/lib/side-process';

export type TestJob =
    | { echo: unknown; afterMs?: number }
    | { setting: string }
    | { fail: string }
    | { exit: number }
    | { spin: true }
    | { fill: true }
    | { pid: true };

answerJobs(async (job: TestJob) => {
    if ('echo' in job) {
        await Bun.sleep(job.afterMs ?? 0);

        return job.echo;
    }

    if ('setting' in job)
        return process.env[job.setting];

    if ('fail' in job)
        throw new TypeError(job.fail);

    if ('exit' in job)
        process.exit(job.exit);

    if ('spin' in job) {
        for (;;) { /* never ends, and never looks up */ }
    }

    if ('fill' in job) {
        for (const kept: Uint8Array[] = []; ;)
            kept.push(new Uint8Array(50_000_000).fill(1));
    }

    return process.pid;
});
