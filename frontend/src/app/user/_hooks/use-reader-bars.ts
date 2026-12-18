'use client';

// Which of the reader's three places holds Aa and ⋯ (one at a time): the page's Back row, the docked bar (from lg) or the
// phone bar. Both bars and the row read it from here, so they always agree.

import { useEffect, useState, type FocusEvent, type RefObject } from 'react';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { useReadingDirection, type ReadingDirection } from './use-reading-direction';

export type ReaderPlace = 'row' | 'dock' | 'phone';

export interface ReaderBars {
    // The place whose controls are real; the others hold an invisible placeholder of the same size.
    active: ReaderPlace;
    isDockShown: boolean;
    phonePlace: ReadingDirection;
    isDesktop: boolean;
    isTunerOpen: boolean;
    setTunerOpen: (open: boolean) => void;
    // On each place: focus inside it holds it shown and active, so a scroll never unmounts or hides the focused control.
    focusProps: (place: ReaderPlace) => { onFocus: () => void; onBlur: (event: FocusEvent<HTMLElement>) => void };
}

// `articleId`: the title mounts with the article, after any loading screen, and is watched from then.
export function useReaderBars(titleRef: RefObject<HTMLElement | null>, articleId: string | undefined): ReaderBars {
    const direction = useReadingDirection();
    const isDesktop = useMediaQuery('(width >= 64rem)', false);
    const [titleAway, setTitleAway] = useState(false);
    const [focusedPlace, setFocusedPlace] = useState<ReaderPlace | null>(null);
    // Where the tuner is open: it lives in that place's controls, so the place holds until it closes.
    const [tunerPlace, setTunerPlace] = useState<ReaderPlace | null>(null);
    const isDockShown = titleAway || focusedPlace === 'dock' || tunerPlace === 'dock';
    const phonePlace = focusedPlace === 'phone' || tunerPlace === 'phone' ? 'up' : direction;
    const shownBar = isDesktop ? (isDockShown ? 'dock' : null) : phonePlace === 'up' ? 'phone' : null;
    const active = tunerPlace ?? (focusedPlace === 'row' ? 'row' : (shownBar ?? 'row'));

    // The header covers the top 4rem, so a title under it counts as gone.
    useEffect(() => {
        const heading = titleRef.current;

        if (!heading)
            return;

        const observer = new IntersectionObserver(([entry]) => setTitleAway(entry ? !entry.isIntersecting : false), { rootMargin: '-64px 0px 0px 0px' });

        observer.observe(heading);

        return () => observer.disconnect();
    }, [titleRef, articleId]);

    return {
        active,
        isDockShown,
        phonePlace,
        isDesktop,
        isTunerOpen: tunerPlace !== null,
        setTunerOpen: (open) => setTunerPlace(open ? active : null),
        focusProps: (place) => ({
            onFocus: () => setFocusedPlace(place),
            onBlur: (event) => !event.currentTarget.contains(event.relatedTarget) && setFocusedPlace(null),
        }),
    };
}
