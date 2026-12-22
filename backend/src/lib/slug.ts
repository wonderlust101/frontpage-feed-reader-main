// Free slugs among one reader's own: the first come keeps the plain one, later ones get -2, -3 ….

import { uuid } from '@frontpage/shared/requests';

/**
 * Whether a slug can be one of the reader's: no row of theirs has it, and it isn't UUID-shaped (the API reads a UUID in
 * an address as an id, so that page could never be found).
 *
 * @param slug - The slug to check.
 * @param taken - The reader's slugs in the same table, plus any reserved ones.
 * @returns True when the slug is free.
 */
export function isFreeSlug(slug: string, taken: ReadonlySet<string>): boolean {
    return !taken.has(slug) && !uuid.safeParse(slug).success;
}

/**
 * `base` if it is free ({@link isFreeSlug}), else the first free `base-2`, `base-3` ….
 *
 * @param base - The slug the name gives (slugify), at most 60 characters so a suffix still fits.
 * @param taken - The reader's slugs in the same table, plus any reserved ones.
 * @returns A slug not in `taken`.
 */
export function pickFreeSlug(base: string, taken: ReadonlySet<string>): string {
    if (isFreeSlug(base, taken))
        return base;

    for (let n = 2; ; n++) {
        if (!taken.has(`${base}-${n}`))
            return `${base}-${n}`;
    }
}
