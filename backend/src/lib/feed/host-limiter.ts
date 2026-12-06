import { setTimeout as sleep } from 'node:timers/promises';

export interface HostLimiter {
    acquire: (host: string, maxWaitMs: number, signal?: AbortSignal) => Promise<Release | null>;
}

type Release = () => void;

interface HostLimits {
    maxConcurrent: number;
    minIntervalMs: number;
}

interface HostState {
    active: number;
    lastStartAt: number;
}

const POLL_MS = 50;

/**
 * Politeness per feed host: at most `maxConcurrent` fetches at once, started at least `minIntervalMs` apart.
 *
 * @remarks The state lives in this process, which is enough for the one Railway server. Waiters poll rather than
 * queue, so a wait is bounded but not fair.
 * @param limits - The per-host limits.
 * @returns A limiter whose `acquire` waits for a slot on a host.
 */
export function createHostLimiter({ maxConcurrent, minIntervalMs }: HostLimits): HostLimiter {
    const hosts = new Map<string, HostState>();

    /**
     * Takes a slot when the host has one free and its gap since the last start has passed.
     *
     * @param host - The feed's hostname.
     * @returns A function that gives the slot back (safe to call twice), or null when there's no slot now.
     */
    function tryStart(host: string): Release | null {
        const now = Date.now();
        const state = hosts.get(host) ?? { active: 0, lastStartAt: -Infinity };

        if (state.active >= maxConcurrent || now - state.lastStartAt < minIntervalMs)
            return null;

        state.active++;
        state.lastStartAt = now;
        hosts.set(host, state);

        let released = false;

        return () => {
            if (released)
                return;

            released = true;
            state.active--;
            forgetWhenIdle(host, state);
        };
    }

    /**
     * Drops an idle host's entry once its gap has passed, so the map only holds hosts fetched recently.
     *
     * @param host - The feed's hostname.
     * @param state - The entry to drop, if it's still the host's and still idle by then.
     */
    function forgetWhenIdle(host: string, state: HostState) {
        if (state.active > 0)
            return;

        const gapLeftMs = Math.max(0, state.lastStartAt + minIntervalMs - Date.now());

        setTimeout(() => {
            if (state.active === 0 && hosts.get(host) === state)
                hosts.delete(host);
        }, gapLeftMs).unref();
    }

    /**
     * Waits for a slot on the host.
     *
     * @param host - The feed's hostname.
     * @param maxWaitMs - How long to wait at most.
     * @param signal - Stops the wait (within one poll); it then rejects with the signal's reason.
     * @returns A function that gives the slot back once the fetch is done, or null when none freed up in time.
     */
    async function acquire(host: string, maxWaitMs: number, signal?: AbortSignal): Promise<Release | null> {
        const deadline = Date.now() + maxWaitMs;

        for (;;) {
            signal?.throwIfAborted();

            const release = tryStart(host);

            if (release)
                return release;

            if (Date.now() >= deadline)
                return null;

            await sleep(Math.min(POLL_MS, deadline - Date.now()));
        }
    }

    return { acquire };
}
