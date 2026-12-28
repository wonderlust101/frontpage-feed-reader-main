// The tour's pages, as their addresses and on the screen.

import type { TipPage } from '@/features/hints/tips';
import type { TourStop } from '@/features/hints/tour-steps';
import { DISCOVER_PAGE, READER_HOME, SUBSCRIPTIONS_PAGE } from '@/lib/routes';
import { articleFromPath, scopeFromPath } from './page-scope';

// An article on Discover isn't one: the reader may not follow its feed, so its ⋯ has less to show.
export function tourPageAt(pathname: string): TourStop | null {
    if (pathname === READER_HOME)
        return 'front-page';

    if (pathname === SUBSCRIPTIONS_PAGE)
        return 'subscriptions';

    if (pathname === DISCOVER_PAGE)
        return 'discover';

    return scopeFromPath(pathname) && articleFromPath(pathname) ? 'article' : null;
}

// The page's own tip; Add Feed's is the dialog's.
export function tipPageAt(pathname: string): TipPage | null {
    if (pathname === DISCOVER_PAGE)
        return 'discover';

    const scope = scopeFromPath(pathname);

    return scope && scope.kind !== 'all' && !articleFromPath(pathname) ? scope.kind : null;
}

// The front page's way into an article: the first story that opens in the app rather than on its own site.
export function firstStory(): HTMLElement | null {
    const links = document.querySelectorAll<HTMLElement>(`main [data-layout] article h3 a[href^="${READER_HOME}/"]`);

    return Array.from(links).find((link) => link.checkVisibility()) ?? null;
}
