'use client';

// Around every page of the reader's: tells the tour when a page of it is left and when a feed is followed on Discover, and
// loads the guides only once a tour or a tip has something to show, so other readers don't download them.

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useEffect, useEffectEvent, useRef } from 'react';
import { dueHint } from '@/features/hints/due-hint';
import { HINT_OF, TOUR_STEPS } from '@/features/hints/tour-steps';
import { isDiscoverPath } from '@/lib/routes';
import { useTour } from '../_hooks/use-tour';
import { useVerifyDue } from '../_hooks/use-verify-due';
import { useFollows, useFollowStore } from '../_lib/follow-store';
import { tipPageAt, tourPageAt } from '../_lib/tour-pages';
import { useTourState } from '../_lib/tour-store';

// Its code may not come (offline, or an old tab after a deploy): the tour ends then, not the whole page.
const TourGuide = dynamic(() => import('./tour-guide').then((module) => module.TourGuide, () => LostGuide), { ssr: false });

// A tip that can't be loaded isn't missed.
const TipGuide = dynamic(() => import('./tip-guide').then((module) => module.TipGuide, () => () => null), { ssr: false });

export function TourLoader() {
    const pathname = usePathname();
    const { tour, leave, setDone, isSeen, closeTip } = useTour();
    const isAddingFeed = useTourState((state) => state.isAddingFeed);
    const isVerifyDue = useVerifyDue();
    const follows = useFollowStore();
    const isFollowing = useFollows((state) => Object.values(state.wishes).some(Boolean));
    const shownPath = useRef(pathname);
    const tipPage = isAddingFeed ? 'add-feed' : tipPageAt(pathname);
    const seen = tipPage && isSeen(HINT_OF[tipPage]) ? [HINT_OF[tipPage]] : [];
    const isTipDue = tipPage !== null && dueHint({ verify: isVerifyDue, tour, seen, page: tipPage, feeds: 0, controls: [] }) === 'tip';
    // While a follow is on its way: done if the server says yes, else the tip comes back.
    const isTipHeld = isFollowing && tipPage === 'discover';

    // From one article to the next the tour goes along.
    const moved = useEffectEvent((from: string) => {
        const page = tourPageAt(from);
        const next = tourPageAt(pathname);

        if (page ? page !== next : from !== pathname)
            leave(page, next === 'article');
    });

    useEffect(() => {
        moved(shownPath.current);
        shownPath.current = pathname;
    }, [pathname]);

    // What Discover's tip says, done: also on an article opened there, which has no tip.
    const followed = useEffectEvent(() => {
        if (!isDiscoverPath(pathname))
            return;

        if (tour.kind === 'running' && tour.page === 'discover')
            setDone(TOUR_STEPS.discover.map((step) => step.target));
        else if (!isSeen(HINT_OF.discover))
            closeTip('discover');
    });

    useEffect(() => follows.subscribe((now, was) => {
        if (now.filedIn !== was.filedIn)
            followed();
    }), [follows]);

    return (
        <>
            {tour.kind !== 'idle' && tour.kind !== 'paused' && <TourGuide isFollowing={isFollowing} />}
            {isTipDue && !isTipHeld && <TipGuide key={tipPage} page={tipPage} />}
        </>
    );
}

function LostGuide() {
    const { giveUp } = useTour();
    const end = useEffectEvent(giveUp);

    useEffect(() => end(), []);

    return null;
}
