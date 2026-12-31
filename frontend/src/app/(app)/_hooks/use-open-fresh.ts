// Opening a list from a link shows it up to date with the counts beside it, the list already on screen included. Back is
// left alone: its list keeps the place the reader left.

import { useQueryClient } from '@tanstack/react-query';
import type { MouseEvent } from 'react';
import { itemsKey } from '@/lib/query/keys';
import { isSettingsPath } from '@/lib/routes';
import { articleFromPath, resolvePathScope, scopeFromPath } from '../_lib/page-scope';
import { isPlainClick } from '../_lib/plain-click';
import { useReaderNavStore } from '../_lib/reader-nav-store';

interface OpenFresh {
    // For search, which goes to its result from code.
    openFresh: (href: string) => void;
    // For every link: put on an element round them, it hears each click as it bubbles up.
    onLinkClick: (event: MouseEvent<HTMLElement>) => void;
}

export function useOpenFresh(lookups: Parameters<typeof resolvePathScope>[1]): OpenFresh {
    const client = useQueryClient();
    const readerNav = useReaderNavStore();

    function openFresh(href: string) {
        const { pathname } = new URL(href, window.location.href);
        const path = articleFromPath(pathname) === null ? scopeFromPath(pathname) : null;
        const scope = path && resolvePathScope(path, lookups);

        const open = articleFromPath(window.location.pathname);

        // Back: its own click handler has run by now, and asked for the open article's row. (Any other article's is a leftover:
        // an article asks however it is left, and only a list with its row takes that back.)
        if (!scope || (open !== null && readerNav.getState().returnTo === open))
            return;

        // Only this list: marking the others would lose the reader's place in them. On screen it is read now; off it,
        // useFreshOnReturn reads it as it shows.
        void client.invalidateQueries({ queryKey: itemsKey(scope), refetchType: client.isMutating() === 0 ? 'active' : 'none' });

        if (pathname === window.location.pathname)
            window.scrollTo({ top: 0 });
    }

    function onLinkClick(event: MouseEvent<HTMLElement>) {
        const link = event.target instanceof Element ? event.target.closest('a') : null;

        // A hash is a place on a page, as the skip links' are, not a list to open.
        if (!link || !isPlainClick(event) || link.origin !== window.location.origin || link.hash)
            return;

        // Settings' link back to the article: the page before it is Settings now, not the list a row opened it from.
        if (isSettingsPath(window.location.pathname) && articleFromPath(link.pathname) !== null)
            readerNav.getState().setOpenedFrom(null);

        openFresh(link.href);
    }

    return { openFresh, onLinkClick };
}
