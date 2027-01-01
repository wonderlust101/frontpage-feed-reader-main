import { MemoryStore, type Options } from 'express-rate-limit';

export interface HourlyLimit {
    /** Counts one more, and answers the seconds to wait: 0 within the limit. */
    count: (who: string) => Promise<number>;
    /** The seconds to wait before one more fits, counting nothing: 0 while one does. */
    check: (who: string) => Promise<number>;
    /** Forgets what was counted. */
    reset: (who: string) => void;
}

const WINDOW_MS = 60 * 60 * 1000;

/**
 * Limits how often something happens in an hour for one inbox ({@link inboxOf}) or one visitor.
 *
 * @remarks Like the other limits, the count lives in this process and starts again with it.
 * @param limit - How many each gets in an hour, from the first one.
 * @param follower - Another count that starts its hour over with this one.
 * @returns The limit, with nothing counted yet.
 */
export function createHourlyLimit(limit: number, follower?: HourlyLimit): HourlyLimit {
    const store = new MemoryStore();

    store.init({ windowMs: WINDOW_MS } as Options);

    const secondsUntil = (resetTime: Date | undefined) => Math.max(1, Math.ceil(((resetTime?.getTime() ?? Date.now() + WINDOW_MS) - Date.now()) / 1000));

    return {
        count: async (who) => {
            if (!(await store.get(who)))
                follower?.reset(who);

            const { totalHits, resetTime } = await store.increment(who);

            return totalHits > limit ? secondsUntil(resetTime) : 0;
        },
        check: async (who) => {
            const counted = await store.get(who);

            return counted && counted.totalHits >= limit ? secondsUntil(counted.resetTime) : 0;
        },
        reset: (who) => void store.resetKey(who),
    };
}

/**
 * The inbox an address delivers to, so that one inbox has one count: `name+anything@` arrives at `name@` with most mail
 * services, and Gmail ignores dots as well.
 *
 * @remarks Only for counting: to sign in, these are different addresses. Where a + isn't special, two people share a count.
 * @param email - The address, in any case; what isn't one is counted as it is.
 * @returns The inbox, in small letters.
 */
export function inboxOf(email: string): string {
    const address = email.toLowerCase().replace(/^([^+@]+)\+[^@]*@/, '$1@');
    const gmailName = /^([^@]+)@g(?:oogle)?mail\.com$/.exec(address)?.[1];

    return gmailName ? `${gmailName.replaceAll('.', '')}@gmail.com` : address;
}
