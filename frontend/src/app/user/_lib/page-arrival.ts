// How a page under /user arrives: an article slides in from the right, a list after an article from the left, any
// other list fades and rises; the first page of a visit, or the same page again, holds still.

export type Arrival = 'none' | 'rise' | 'forward' | 'back';

const ARTICLE_PATH = /\/a\/[^/]+$/;

export function arrivalOf(from: string | null, to: string): Arrival {
    if (from === null || from === to)
        return 'none';

    if (ARTICLE_PATH.test(to))
        return 'forward';

    return ARTICLE_PATH.test(from) ? 'back' : 'rise';
}
