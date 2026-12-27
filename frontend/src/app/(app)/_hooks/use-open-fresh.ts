// Opening a list from a link shows it up to date with the counts beside it, the list already on screen included. Back is
// left alone: its list keeps the place the reader left.

import { useQueryClient } from '@tanstack/react-query';
import type { MouseEvent } from 'react';
import { itemsKey } from '@/lib/query/keys';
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

        // Back has said where it returns to by now: its own click handler runs before the click gets here.
        if (!scope || readerNav.getState().returnTo !== null)
            return;

        // Only this list: marking the others would lose the reader's place in them. On screen it is read now; off it,
        // useFreshOnReturn reads it as it shows.
        void client.invalidateQueries({ queryKey: itemsKey(scope), refetchType: client.isMutating() === 0 ? 'active' : 'none' });

        if (pathname === window.location.pathname)
            window.scrollTo({ top: 0 });
    }

    function onLinkClick(event: MouseEvent<HTMLElement>) {
        const link = event.target instanceof Element ? event.target.closest('a') : null;

        if (link && isPlainClick(event) && link.origin === window.location.origin)
            openFresh(link.href);
    }

    return { openFresh, onLinkClick };
}
