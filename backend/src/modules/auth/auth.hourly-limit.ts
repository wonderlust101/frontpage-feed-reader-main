import { MemoryStore, type Options } from 'express-rate-limit';

const WINDOW_MS = 60 * 60 * 1000;

/**
 * Counts how often something happens in an hour for one inbox ({@link inboxOf}) or one visitor.
 *
 * @remarks Like the other limits, the count lives in this process and starts again with it.
 * @param limit - How many each gets in an hour, from the first one.
 * @returns A function that counts one more for an inbox or a visitor, and answers the seconds to wait: 0 within the limit.
 */
export function createHourlyLimit(limit: number): (who: string) => Promise<number> {
    const store = new MemoryStore();

    store.init({ windowMs: WINDOW_MS } as Options);

    return async (who) => {
        const { totalHits, resetTime } = await store.increment(who);
        const waitMs = (resetTime?.getTime() ?? Date.now() + WINDOW_MS) - Date.now();

        return totalHits > limit ? Math.max(1, Math.ceil(waitMs / 1000)) : 0;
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
