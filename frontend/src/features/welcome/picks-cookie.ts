// The welcome's picks, kept per device until Follow, so a reload or Skip loses nothing and the server draws them in the first
// paint. The reader's id comes first, so another account in this browser starts empty: `<id>:<moods>:<off>:<changed>`.

import { slugify } from '@frontpage/shared';
import { CATALOGUE, MOODS } from '@frontpage/shared/catalogue';
import { NO_PICKS, type Picks } from './picks';

export const PICKS_COOKIE = 'frontpage-welcome-picks';

const THIRTY_DAYS_IN_SECONDS = 60 * 60 * 24 * 30;

const MOOD_IDS = MOODS.map((mood) => mood.id);

const CATEGORY_IDS = CATALOGUE.map((category) => category.id);

// As the API makes them (guest.service.ts).
const FEED_SLUGS = CATALOGUE.flatMap((category) => category.feeds.map((feed) => slugify(feed.title, 'feed')));

// `value` as next/headers gives it: already decoded, so it must not be decoded again. Names the catalogue doesn't have are dropped.
export function readPicks(value: string | undefined, userId: string): Picks {
    const [moods, off, changed, ...rest] = value?.startsWith(`${userId}:`) ? value.slice(userId.length + 1).split(':') : [];

    if (moods === undefined || off === undefined || changed === undefined || rest.length > 0)
        return NO_PICKS;

    return { moods: knownNames(moods, MOOD_IDS), changed: knownNames(changed, FEED_SLUGS), off: knownNames(off, CATEGORY_IDS) };
}

// The Set-Cookie string for document.cookie, as is clearPicks's.
export function writePicks({ moods, off, changed }: Picks, userId: string): string {
    const lists = [moods, off, changed].map((names) => names.join('.')).join(':');

    return `${PICKS_COOKIE}=${encodeURIComponent(userId)}:${lists}; path=/; max-age=${THIRTY_DAYS_IN_SECONDS}; samesite=lax`;
}

export function clearPicks(): string {
    return `${PICKS_COOKIE}=; path=/; max-age=0; samesite=lax`;
}

// In the order written, each once.
function knownNames<T extends string>(list: string, known: readonly T[]): T[] {
    return [...new Set(list.split('.').flatMap((name) => known.find((other) => other === name) ?? []))];
}
