'use client';

// Around every page of the reader's: tells the tour when a page of it is left, and loads its guide only once there is
// something to show, so readers who never take it don't download it.

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useEffect, useEffectEvent, useRef } from 'react';
import { useTour } from '../_hooks/use-tour';
import { tourPageAt } from '../_lib/tour-pages';

const TourGuide = dynamic(() => import('./tour-guide').then((module) => module.TourGuide), { ssr: false });

export function TourLoader() {
    const pathname = usePathname();
    const { tour, leave } = useTour();
    const shownPath = useRef(pathname);

    // From one article to the next the tour goes along.
    const moved = useEffectEvent((from: string) => {
        const page = tourPageAt(from);
        const next = tourPageAt(pathname);

        if (page && page !== next)
            leave(page, next === 'article');
    });

    useEffect(() => {
        moved(shownPath.current);
        shownPath.current = pathname;
    }, [pathname]);

    return tour.kind !== 'idle' && tour.kind !== 'paused' && <TourGuide />;
}
