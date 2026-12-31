// Work that a stranger's feed, article or picture can make endless or huge runs in a process of its own: the server goes on
// answering meanwhile, and a process, unlike a function, can be stopped.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Subprocess } from 'bun';

export interface SideProcessOptions {
    /** How long one job may take, in milliseconds; past it the process is stopped. */
    limitMs: number;
    /** How much memory the process may use during a job, in megabytes (watched on Linux only). */
    maxMemoryMb?: number;
    /** How long the process is kept without a job, in milliseconds. */
    idleMs?: number;
}

export interface SideProcess<Job, Answer> {
    /**
     * Runs one job; jobs take turns.
     *
     * @param job - What the script's {@link answerJobs} is called with: anything structured clone can copy.
     * @returns What it returned.
     * @throws {SideProcessStoppedError} When the job took too long or too much memory.
     * @throws {Error} What the job threw (its message and stack), or that the process ended by itself.
     */
    run: (job: Job) => Promise<Answer>;
    /** Ends the process, and the job it is on; the next job starts a new one. */
    stop: () => void;
}

type Reply<Answer> = { answer: Answer } | { error: { name: string; message: string; stack?: string } };

const DEFAULT_MAX_MEMORY_MB = 1_024;
const DEFAULT_IDLE_MS = 5_000;
const MEMORY_CHECK_MS = 50;

/** A job stopped for taking too long or too much memory: its input's fault, not a bug of ours. */
export class SideProcessStoppedError extends Error {}

/**
 * A process that does one kind of work, started at the first job, kept for the next, and ended when idle.
 *
 * @param script - The script it runs, which calls {@link answerJobs}.
 * @param options - The limits of one job, and how long the process waits for another.
 * @returns How to run a job, and to end the process.
 */
export function createSideProcess<Job, Answer>(script: URL, options: SideProcessOptions): SideProcess<Job, Answer> {
    const { limitMs, maxMemoryMb = DEFAULT_MAX_MEMORY_MB, idleMs = DEFAULT_IDLE_MS } = options;
    let child: Subprocess | undefined;
    let current: ReturnType<typeof Promise.withResolvers<Reply<Answer>>> | undefined;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    let lastJob: Promise<unknown> = Promise.resolve();

    /**
     * Starts the process. It never keeps this one alive: a running job's timer does that.
     *
     * @returns The process.
     */
    function start(): Subprocess {
        const started = Bun.spawn([process.execPath, '--no-env-file', fileURLToPath(script)], {
            serialization: 'advanced',
            // Named: left out, Bun passes what this process was started with, without what a .env file added.
            env: process.env,
            stdio: ['ignore', 'inherit', 'inherit'],
            ipc: (reply, from) => {
                // The answer of a stopped process can still be on its way when the next job has begun.
                if (from === child)
                    current?.resolve(reply as Reply<Answer>);
            },
            onExit: (ended, code, signal) => {
                if (child !== ended)
                    return;

                child = undefined;
                current?.reject(new Error(`The side process ended by itself (${signal ?? code})`));
            },
        });

        started.unref();

        return started;
    }

    /**
     * Ends the process and refuses the job it is on.
     *
     * @param reason - Why, for the log.
     */
    function end(reason: string): void {
        const stopped = child;

        clearTimeout(idleTimer);
        // First, so its exit isn't taken for one of its own.
        child = undefined;
        stopped?.kill('SIGKILL');
        current?.reject(new SideProcessStoppedError(reason));
    }

    /**
     * Runs a job whose turn it is.
     *
     * @param job - The job.
     * @returns Its answer.
     */
    async function runNow(job: Job): Promise<Answer> {
        clearTimeout(idleTimer);
        child ??= start();
        current = Promise.withResolvers();

        const { pid } = child;
        const timer = setTimeout(() => end(`The job took longer than ${limitMs} ms`), limitMs);
        const memoryTimer = setInterval(() => {
            if (memoryMb(pid) > maxMemoryMb)
                end(`The job took more than ${maxMemoryMb} MB of memory`);
        }, MEMORY_CHECK_MS);

        try {
            child.send(job);

            const reply = await current.promise;

            if ('error' in reply)
                throw Object.assign(new Error(reply.error.message), reply.error);

            return reply.answer;
        } finally {
            current = undefined;
            clearTimeout(timer);
            clearInterval(memoryTimer);

            // What a big job left behind would count against the next one.
            if (memoryMb(pid) > maxMemoryMb / 2)
                end('Too much memory left in use');

            idleTimer = setTimeout(() => end('Idle'), idleMs);
            idleTimer.unref();
        }
    }

    return {
        run: (job) => {
            const answer = lastJob.then(() => runNow(job));

            lastJob = answer.catch(() => {});

            return answer;
        },
        stop: () => end('Stopped'),
    };
}

/**
 * Makes the script it is called from the other side of a {@link createSideProcess}: every job goes through `work`.
 *
 * @remarks Ctrl+C in a terminal, and some hosts' stop signal, reach this process too. It leaves both to the server, which
 * may be waiting for a job, and ends when the server does.
 * @param work - Does one job; what it throws goes back as the job's error.
 */
export function answerJobs<Job>(work: (job: Job) => unknown): void {
    process.on('SIGINT', () => {});
    process.on('SIGTERM', () => {});
    process.on('disconnect', () => process.exit(0));
    process.on('message', async (job) => {
        try {
            process.send!({ answer: await work(job as Job) });
        } catch (err) {
            const { name, message, stack } = err instanceof Error ? err : new Error(String(err));

            process.send!({ error: { name, message, stack } });
        }
    });
}

/**
 * How much memory a process uses.
 *
 * @param pid - Its id.
 * @returns Megabytes; 0 when it has ended, or where the system has no `/proc` (macOS, Windows).
 */
function memoryMb(pid: number): number {
    try {
        return Number(/VmRSS:\s+(\d+) kB/.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))?.[1] ?? 0) / 1_024;
    } catch {
        return 0;
    }
}
