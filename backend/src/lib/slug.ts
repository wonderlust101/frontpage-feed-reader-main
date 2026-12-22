// Free slugs among one reader's own: the first come keeps the plain one, later ones get -2, -3 ….

import { uuid } from '@frontpage/shared/requests';

/**
 * `base` if no row of the reader's has it, else the first free `base-2`, `base-3` …. A UUID-shaped slug counts as
 * taken: the API reads a UUID in an address as an id.
 *
 * @param base - The slug the name gives (slugify), at most 60 characters so a suffix still fits.
 * @param taken - The reader's slugs in the same table, plus any reserved ones.
 * @returns A slug not in `taken`.
 */
export function pickFreeSlug(base: string, taken: ReadonlySet<string>): string {
    if (!taken.has(base) && !uuid.safeParse(base).success)
        return base;

    for (let n = 2; ; n++) {
        if (!taken.has(`${base}-${n}`))
            return `${base}-${n}`;
    }
}
