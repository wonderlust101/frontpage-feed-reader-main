import { MemoryStore, type Options } from 'express-rate-limit';

const WINDOW_MS = 60 * 60 * 1000;

/**
 * Counts what is asked for one email address in an hour, whoever asks: Better Auth's own limits count visitors, so many
 * visitors could flood one inbox, or keep guessing at one account's codes.
 *
 * @remarks Like the other limits, the count lives in this process and starts again with it.
 * @param limit - How many an address gets in an hour, from the first one.
 * @returns A function that counts one more for an address, and answers the seconds to wait: 0 within the limit.
 */
export function createAddressLimit(limit: number): (email: string) => Promise<number> {
    const store = new MemoryStore();

    store.init({ windowMs: WINDOW_MS } as Options);

    return async (email) => {
        const { totalHits, resetTime } = await store.increment(email.toLowerCase());
        const waitMs = (resetTime?.getTime() ?? Date.now() + WINDOW_MS) - Date.now();

        return totalHits > limit ? Math.max(1, Math.ceil(waitMs / 1000)) : 0;
    };
}
