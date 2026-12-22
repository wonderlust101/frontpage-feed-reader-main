// How a reader page arrives: an article slides in from the right, a list after an article from the left, any
// other list fades and rises; the first page of a visit, or the same page again, holds still.

import { articleFromPath } from './page-scope';

export type Arrival = 'none' | 'rise' | 'forward' | 'back';

export function arrivalOf(from: string | null, to: string): Arrival {
    if (from === null || from === to)
        return 'none';

    if (articleFromPath(to) !== null)
        return 'forward';

    return articleFromPath(from) !== null ? 'back' : 'rise';
}
