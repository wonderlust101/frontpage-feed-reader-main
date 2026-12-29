import { ServiceUnavailableError } from '../../errors';

export interface WorkLimiter {
    /**
     * Runs `job` when a slot is free, in the order callers asked; past a host whose slots are all taken, the next one goes.
     *
     * @param job - The work; it holds its slot until the promise settles.
     * @param host - What `maxPerHost` counts by; without one, only `maxActive` counts.
     * @returns What the job returned.
     * @throws {ServiceUnavailableError} `busy` (503, Retry-After 1) when too many jobs wait, or this one waited too long.
     */
    run<T>(job: () => Promise<T>, host?: string): Promise<T>;
}

export interface WorkLimiterOptions {
    /** How many jobs run at once. */
    maxActive: number;
    /** How many of them may be for one host, so one that stops answering can't take every slot. */
    maxPerHost?: number;
    /** How many more may wait for a slot. */
    maxWaiting: number;
    /** How long a job may wait for a slot before it is refused, in milliseconds. */
    maxWaitMs: number;
}

interface Waiter {
    host: string | undefined;
    start: () => void;
}

/**
 * Caps how many jobs run at once; the rest wait in a first-in, first-out queue with a limit on its length and on
 * each job's wait.
 *
 * @param options - The limits.
 * @returns The limiter.
 */
export function createWorkLimiter({ maxActive, maxPerHost = maxActive, maxWaiting, maxWaitMs }: WorkLimiterOptions): WorkLimiter {
    let active = 0;
    const activeOn = new Map<string, number>();
    const waiting: Waiter[] = [];

    /**
     * Whether a job for this host could start now.
     *
     * @param host - The host, if the job names one.
     * @returns True when a slot is free, and the host isn't at its own limit.
     */
    function hasSlot(host: string | undefined): boolean {
        return active < maxActive && (host === undefined || (activeOn.get(host) ?? 0) < maxPerHost);
    }

    /**
     * Counts a job that starts (1) or ends (-1); a host with none left is forgotten.
     *
     * @param host - The host, if the job names one.
     * @param change - 1 or -1.
     */
    function count(host: string | undefined, change: 1 | -1): void {
        active += change;

        if (host === undefined)
            return;

        const onHost = (activeOn.get(host) ?? 0) + change;

        if (onHost > 0)
            activeOn.set(host, onHost);
        else
            activeOn.delete(host);
    }

    /**
     * Gives the slot back, and starts the longest-waiting job that can now run, if any.
     *
     * @param host - The host the ended job named.
     */
    function release(host: string | undefined): void {
        count(host, -1);

        const next = waiting.findIndex((waiter) => hasSlot(waiter.host));

        if (next === -1)
            return;

        const [waiter] = waiting.splice(next, 1);

        count(waiter!.host, 1);
        waiter!.start();
    }

    /**
     * Resolves once this caller holds a slot.
     *
     * @param host - The host the job names, if any.
     * @throws {ServiceUnavailableError} `busy` when the queue is full or the wait runs out (the caller leaves the queue).
     */
    async function acquire(host: string | undefined): Promise<void> {
        if (hasSlot(host)) {
            count(host, 1);

            return;
        }

        if (waiting.length >= maxWaiting)
            throw busy();

        await new Promise<void>((resolve, reject) => {
            const timer = setTimeout(() => {
                waiting.splice(waiting.indexOf(waiter), 1);
                reject(busy());
            }, maxWaitMs);
            const waiter: Waiter = {
                host,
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
        async run<T>(job: () => Promise<T>, host?: string): Promise<T> {
            await acquire(host);

            try {
                return await job();
            } finally {
                release(host);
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
