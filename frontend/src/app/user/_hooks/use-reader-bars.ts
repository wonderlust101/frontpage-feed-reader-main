'use client';

// Which of the reader's three places holds Aa and ⋯ (one at a time): the page's Back row, the docked bar (from lg) or the
// phone bar. Both bars and the row read it from here, so they always agree.

import { useEffect, useState, type FocusEvent, type RefObject } from 'react';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { useReadingDirection, type ReadingDirection } from './use-reading-direction';

export type ReaderPlace = 'row' | 'dock' | 'phone';

type BarPlace = Exclude<ReaderPlace, 'row'>;

export interface ReaderBars {
    // The place whose controls are real; the others hold an invisible placeholder of the same size.
    active: ReaderPlace;
    isDockShown: boolean;
    phonePlace: ReadingDirection;
    isDesktop: boolean;
    isTunerOpen: boolean;
    // Closed with focus going back to Aa (`isReturning`): a bar it was in stays shown, holding the controls, until focus
    // moves, so the Aa it goes to is the same button (the bar would otherwise hide under it). The row isn't held: it may
    // have scrolled away, and the tuner finds the Aa in the bar that takes the controls instead.
    setTunerOpen: (open: boolean, isReturning?: boolean) => void;
    // On each bar: focus inside it holds it shown and active, so a scroll never hides the focused control. The row needs
    // no hold: a shown bar always takes the controls, so the bar on screen is never left with only the placeholder.
    focusProps: (place: BarPlace) => { onFocus: () => void; onBlur: (event: FocusEvent<HTMLElement>) => void };
}

// `articleId`: the title mounts with the article, after any loading screen, and is watched from then.
export function useReaderBars(titleRef: RefObject<HTMLElement | null>, articleId: string | undefined): ReaderBars {
    const direction = useReadingDirection();
    const isDesktop = useMediaQuery('(width >= 64rem)', false);
    const [titleAway, setTitleAway] = useState(false);
    const [focusedPlace, setFocusedPlace] = useState<BarPlace | null>(null);
    // Where the tuner is open: it lives in that place's controls, so the place holds until it closes.
    const [tunerPlace, setTunerPlace] = useState<ReaderPlace | null>(null);
    // The bar the tuner was in, held after it closes until focus moves (onto Aa there, then anywhere).
    const [heldPlace, setHeldPlace] = useState<ReaderPlace | null>(null);
    const place = tunerPlace ?? heldPlace;
    const isDockShown = titleAway || focusedPlace === 'dock' || place === 'dock';
    const phonePlace = focusedPlace === 'phone' || place === 'phone' ? 'up' : direction;
    const shownBar = isDesktop ? (isDockShown ? 'dock' : null) : phonePlace === 'up' ? 'phone' : null;
    const active = place ?? shownBar ?? 'row';

    // The header covers the top 4rem, so a title under it counts as gone.
    useEffect(() => {
        const heading = titleRef.current;

        if (!heading)
            return;

        const observer = new IntersectionObserver(([entry]) => setTitleAway(entry ? !entry.isIntersecting : false), { rootMargin: '-64px 0px 0px 0px' });

        observer.observe(heading);

        return () => observer.disconnect();
    }, [titleRef, articleId]);

    // The hold ends at the first focus change after it starts (Aa taking focus; a bar's own focus hold then keeps it shown).
    useEffect(() => {
        if (!heldPlace)
            return;

        const release = () => setHeldPlace(null);

        document.addEventListener('focusin', release);
        document.addEventListener('pointerdown', release);

        return () => {
            document.removeEventListener('focusin', release);
            document.removeEventListener('pointerdown', release);
        };
    }, [heldPlace]);

    return {
        active,
        isDockShown,
        phonePlace,
        isDesktop,
        isTunerOpen: tunerPlace !== null,
        setTunerOpen: (open, isReturning = false) => {
            setHeldPlace(!open && isReturning && tunerPlace !== 'row' ? tunerPlace : null);
            setTunerPlace(open ? active : null);
        },
        focusProps: (place) => ({
            onFocus: () => setFocusedPlace(place),
            onBlur: (event) => !event.currentTarget.contains(event.relatedTarget) && setFocusedPlace(null),
        }),
    };
}
