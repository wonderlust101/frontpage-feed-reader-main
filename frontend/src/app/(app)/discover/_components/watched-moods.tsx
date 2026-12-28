'use client';

// Around Discover's moods: watches which category is being read, and remembers which story is opened, for the way back.

import { useRef, type MouseEvent, type ReactNode } from 'react';
import { useDiscoverStore } from '@/features/discover/discover-store';
import { DISCOVER_PAGE } from '@/lib/routes';
import { articleFromPath } from '../../_lib/page-scope';
import { isPlainClick } from '../../_lib/plain-click';
import { useReaderNavStore } from '../../_lib/reader-nav-store';
import { useCurrentCategory } from '../_hooks/use-current-category';
import { storyTitleLink } from '../_lib/story-link';

export function WatchedMoods({ children }: { children: ReactNode }) {
    const moodsRef = useRef<HTMLDivElement>(null);
    const store = useDiscoverStore();
    const readerNav = useReaderNavStore();

    useCurrentCategory(moodsRef);

    function leave(event: MouseEvent) {
        const href = (event.target as Element).closest('a')?.getAttribute('href') ?? '';
        const shortId = articleFromPath(href);
        const title = storyTitleLink(href);

        if (!shortId || !title || !isPlainClick(event))
            return;

        readerNav.getState().setOpenedFrom({ href: DISCOVER_PAGE, shortId });
        store.getState().actions.leave({ href, top: title.getBoundingClientRect().top });
    }

    return (
        <div ref={moodsRef} onClick={leave} className="discover-moods">
            {children}
        </div>
    );
}
