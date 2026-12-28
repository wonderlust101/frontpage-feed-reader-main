'use client';

// Arriving at one feed (?feed=nasa) or category (#science, ?category=science), and coming back from an article to its card.
// It stands after the moods, so they are on the page when it runs, on every show of the page.

import { useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { useDiscoverStore } from '@/features/discover/discover-store';
import { DISCOVER_PAGE } from '@/lib/routes';
import { useReaderNavStore } from '../../_lib/reader-nav-store';
import { bringToMiddle, jumpToCategory, rowOf } from '../_lib/jump-to-category';
import { storyTitleLink } from '../_lib/story-link';

export function ArriveAt() {
    const store = useDiscoverStore();
    const readerNav = useReaderNavStore();
    const params = useSearchParams();
    const slug = params.get('feed');
    const category = params.get('category');

    useEffect(() => {
        const { actions, leftFrom } = store.getState();
        const categoryId = category ?? window.location.hash.slice(1);
        const nav = readerNav.getState();
        // An article of the front page's lists leaves its own way back.
        const isBack = nav.returnTo !== null && (nav.openedFrom === null || nav.openedFrom.href === DISCOVER_PAGE);

        // Used up by any arrival: the address changes below, and this runs again.
        nav.setReturnTo(null);

        function arriveAtFeed(slug: string) {
            const card = document.querySelector<HTMLElement>(`.discover-panel [data-feed="${CSS.escape(slug)}"]`);
            const panel = card?.closest<HTMLElement>('.discover-panel');

            if (!card || !panel)
                return;

            // Folded away.
            if (!card.checkVisibility())
                actions.toggle(panel.id);

            // Once it is drawn unfolded.
            requestAnimationFrame(() => {
                bringToMiddle(card);
                actions.hold(rowOf(panel), window.scrollY);
                card.querySelector<HTMLElement>('.discover-follow button')?.focus({ preventScroll: true });
            });
        }

        // The page is drawn anew: the title gets the focus where it stood. On a phone its card may stand further along a row
        // that is swiped, which starts at its beginning again.
        function comeBack() {
            const link = leftFrom && storyTitleLink(leftFrom.href);

            if (!link)
                return;

            if (document.activeElement === null || document.activeElement.matches('body, h1'))
                link.focus({ preventScroll: true });

            // A frame later: the browser brings its own scroll back after this effect.
            requestAnimationFrame(() => {
                link.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' });
                window.scrollBy(0, link.getBoundingClientRect().top - leftFrom.top);
            });
        }

        if (slug)
            arriveAtFeed(slug);
        else if (categoryId)
            jumpToCategory(store, categoryId);
        else if (isBack)
            comeBack();

        // Clean, so a reload or a later Back doesn't arrive again.
        if (slug || categoryId)
            window.history.replaceState(null, '', DISCOVER_PAGE);
    }, [store, readerNav, slug, category]);

    return null;
}
