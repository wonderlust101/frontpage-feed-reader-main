// The welcome's picks, kept per device until Follow, so a reload or Skip loses nothing and the server draws them in the first
// paint. The reader's id comes first, so another account in this browser starts empty: `<id>:<moods>:<on>:<out>:<off>`.

import { MOODS } from '@frontpage/shared/catalogue';
import { CATEGORY_SLUGS, NO_PICKS, type Picks } from './picks';

export const PICKS_COOKIE = 'frontpage-welcome-picks';

const THIRTY_DAYS_IN_SECONDS = 60 * 60 * 24 * 30;

const MOOD_IDS = MOODS.map((mood) => mood.id);

const CATEGORY_IDS = [...CATEGORY_SLUGS.keys()];

const FEED_SLUGS = [...CATEGORY_SLUGS.values()].flat();

// `value` as next/headers gives it: already decoded, so it must not be decoded again. Names the catalogue doesn't have are dropped.
export function readPicks(value: string | undefined, userId: string): Picks {
    const [moods, on, out, off, ...rest] = value?.startsWith(`${userId}:`) ? value.slice(userId.length + 1).split(':') : [];

    if (moods === undefined || on === undefined || out === undefined || off === undefined || rest.length > 0)
        return NO_PICKS;

    return { moods: knownNames(moods, MOOD_IDS), on: knownNames(on, FEED_SLUGS), out: knownNames(out, FEED_SLUGS), off: knownNames(off, CATEGORY_IDS) };
}

// This browser's own copy, newer than what a page Next kept was drawn with; null on the server, which reads the request's.
export function readOwnPicks(userId: string): Picks | null {
    if (typeof document === 'undefined')
        return null;

    const entry = document.cookie.split('; ').find((part) => part.startsWith(`${PICKS_COOKIE}=`));

    // As written, so nothing is decoded that someone could have broken.
    return readPicks(entry?.slice(PICKS_COOKIE.length + 1), encodeURIComponent(userId));
}

// The Set-Cookie string for document.cookie, as is clearPicks's; Secure on https.
export function writePicks({ moods, on, out, off }: Picks, userId: string): string {
    const lists = [moods, on, out, off].map((names) => names.join('.')).join(':');

    return `${PICKS_COOKIE}=${encodeURIComponent(userId)}:${lists}; path=/; max-age=${THIRTY_DAYS_IN_SECONDS}; samesite=lax${secure()}`;
}

export function clearPicks(): string {
    return `${PICKS_COOKIE}=; path=/; max-age=0; samesite=lax${secure()}`;
}

function secure(): string {
    return location.protocol === 'https:' ? '; secure' : '';
}

// In the order written, each once.
function knownNames<T extends string>(list: string, known: readonly T[]): T[] {
    return [...new Set(list.split('.').flatMap((name) => known.find((other) => other === name) ?? []))];
}
