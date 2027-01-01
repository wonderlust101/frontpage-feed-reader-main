import { ServiceUnavailableError } from '../errors';

export interface WorkLimiter {
    /**
     * Runs `job` when a slot is free, in the order callers asked, but past a host or visitor whose slots are all taken, and with
     * somebody else's job before another of the visitor whose job just ended.
     *
     * @param job - The work; it holds its slot until the promise settles.
     * @param source - What `maxPerHost` and `maxPerVisitor` count by; without them, only `maxActive` counts.
     * @returns What the job returned.
     * @throws {ServiceUnavailableError} `busy` (503, Retry-After 1) when too many jobs wait, or this one waited too long.
     */
    run<T>(job: () => Promise<T>, source?: JobSource): Promise<T>;
}

interface JobSource {
    /** The site the job waits for. */
    host?: string;
    /** Whom the job is for. */
    visitor?: string;
}

export interface WorkLimiterOptions {
    /** How many jobs run at once. */
    maxActive: number;
    /** How many of them may be for one host, so one that stops answering can't take every slot. */
    maxPerHost?: number;
    /** How many of them may be for one visitor, so nobody can take every slot. */
    maxPerVisitor?: number;
    /** How many more may wait for a slot. */
    maxWaiting: number;
    /** How many of those may be for one visitor. */
    maxWaitingPerVisitor?: number;
    /** How long a job may wait for a slot before it is refused, in milliseconds. */
    maxWaitMs: number;
}

interface Waiter {
    source: JobSource;
    start: () => void;
}

/**
 * Caps how many jobs run at once; the rest wait in a first-in, first-out queue with a limit on its length and on
 * each job's wait.
 *
 * @param options - The limits.
 * @returns The limiter.
 */
export function createWorkLimiter(options: WorkLimiterOptions): WorkLimiter {
    const { maxActive, maxPerHost = maxActive, maxPerVisitor = maxActive, maxWaiting, maxWaitingPerVisitor = maxWaiting, maxWaitMs } = options;
    let active = 0;
    const activeOnHost = new Map<string | undefined, number>();
    const activeForVisitor = new Map<string | undefined, number>();
    const waiting: Waiter[] = [];

    /**
     * Whether a job from here could start now.
     *
     * @param source - The host and visitor, if the job names them.
     * @returns True when a slot is free, and neither is at its own limit.
     */
    function hasSlot({ host, visitor }: JobSource): boolean {
        return active < maxActive && (activeOnHost.get(host) ?? 0) < maxPerHost && (activeForVisitor.get(visitor) ?? 0) < maxPerVisitor;
    }

    /**
     * Counts a job that starts (1) or ends (-1).
     *
     * @param source - The host and visitor, if the job names them.
     * @param change - 1 or -1.
     */
    function count({ host, visitor }: JobSource, change: 1 | -1): void {
        active += change;
        addTo(activeOnHost, host, change);
        addTo(activeForVisitor, visitor, change);
    }

    /**
     * Gives the slot back, and starts the jobs that can now run. That can be two: one waited for the host, another for the
     * visitor.
     *
     * @param source - The host and visitor the ended job named.
     */
    function release(source: JobSource): void {
        count(source, -1);

        for (let waiter = nextAfter(source); waiter; waiter = nextAfter(source)) {
            waiting.splice(waiting.indexOf(waiter), 1);
            count(waiter.source, 1);
            waiter.start();
        }
    }

    /**
     * The next job to start: the longest-waiting of somebody else's, or of the same visitor's when nobody else has one.
     *
     * @param ended - The host and visitor the ended job named.
     * @returns The job, or undefined when none can start.
     */
    function nextAfter(ended: JobSource): Waiter | undefined {
        const ready = waiting.filter((waiter) => hasSlot(waiter.source));

        return ready.find((waiter) => waiter.source.visitor !== ended.visitor) ?? ready[0];
    }

    /**
     * Resolves once this caller holds a slot.
     *
     * @param source - The host and visitor the job names, if any.
     * @throws {ServiceUnavailableError} `busy` when the queue is full, or the visitor's part of it, or the wait runs out (the
     * caller leaves the queue).
     */
    async function acquire(source: JobSource): Promise<void> {
        if (hasSlot(source)) {
            count(source, 1);

            return;
        }

        if (waiting.length >= maxWaiting || waiting.filter((waiter) => waiter.source.visitor === source.visitor).length >= maxWaitingPerVisitor)
            throw busy();

        await new Promise<void>((resolve, reject) => {
            const timer = setTimeout(() => {
                waiting.splice(waiting.indexOf(waiter), 1);
                reject(busy());
            }, maxWaitMs);
            const waiter: Waiter = {
                source,
                // Its slot is counted already (release), so a job that timed out can never start later.
                start: () => {
                    clearTimeout(timer);
                    resolve();
                },
            };

            waiting.push(waiter);
        });
    }

    return {
        async run<T>(job: () => Promise<T>, source: JobSource = {}): Promise<T> {
            await acquire(source);

            try {
                return await job();
            } finally {
                release(source);
            }
        },
    };
}

/**
 * Adds to one count; a name with none left is forgotten, and a job without a name isn't counted.
 *
 * @param counts - The counts, by name.
 * @param name - The host or visitor.
 * @param change - What to add.
 */
function addTo(counts: Map<string | undefined, number>, name: string | undefined, change: number): void {
    const total = (counts.get(name) ?? 0) + change;

    if (name !== undefined && total > 0)
        counts.set(name, total);
    else
        counts.delete(name);
}

/**
 * The error for a full queue or a wait that ran out.
 *
 * @returns The 503 to throw.
 */
function busy(): ServiceUnavailableError {
    return new ServiceUnavailableError('busy', 'Too much is waiting to be prepared', { retryAfterSeconds: 1 });
}
