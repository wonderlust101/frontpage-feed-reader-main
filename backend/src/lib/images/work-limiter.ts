import { ServiceUnavailableError } from '../../errors';

export interface WorkLimiter {
    /**
     * Runs `job` when a slot is free, in the order callers asked.
     *
     * @param job - The work; it holds its slot until the promise settles.
     * @returns What the job returned.
     * @throws {ServiceUnavailableError} `busy` (503, Retry-After 1) when too many jobs wait, or this one waited too long.
     */
    run<T>(job: () => Promise<T>): Promise<T>;
}

export interface WorkLimiterOptions {
    /** How many jobs run at once. */
    maxActive: number;
    /** How many more may wait for a slot. */
    maxWaiting: number;
    /** How long a job may wait for a slot before it is refused, in milliseconds. */
    maxWaitMs: number;
}

/**
 * Caps how many jobs run at once; the rest wait in a first-in, first-out queue with a limit on its length and on
 * each job's wait.
 *
 * @param options - The three limits.
 * @returns The limiter.
 */
export function createWorkLimiter({ maxActive, maxWaiting, maxWaitMs }: WorkLimiterOptions): WorkLimiter {
    let active = 0;
    const waiting: (() => void)[] = [];

    /** Hands the slot being freed to the longest-waiting job, if any. */
    function release(): void {
        const next = waiting.shift();

        if (next)
            next();
        else
            active--;
    }

    /**
     * Resolves once this caller holds a slot.
     *
     * @throws {ServiceUnavailableError} `busy` when the queue is full or the wait runs out (the caller leaves the queue).
     */
    async function acquire(): Promise<void> {
        if (active < maxActive) {
            active++;

            return;
        }

        if (waiting.length >= maxWaiting)
            throw busy();

        await new Promise<void>((resolve, reject) => {
            const timer = setTimeout(() => {
                waiting.splice(waiting.indexOf(start), 1);
                reject(busy());
            }, maxWaitMs);

            // The slot is handed over without `active` changing, so a timed-out job can never start later.
            /**
             *
             */
            function start(): void {
                clearTimeout(timer);
                resolve();
            }

            waiting.push(start);
        });
    }

    return {
        async run<T>(job: () => Promise<T>): Promise<T> {
            await acquire();

            try {
                return await job();
            } finally {
                release();
            }
        },
    };
}

/**
 * The error for a full queue or a wait that ran out.
 *
 * @returns The 503 to throw.
 */
function busy(): ServiceUnavailableError {
    return new ServiceUnavailableError('busy', 'Too many images are being prepared', { retryAfterSeconds: 1 });
}
