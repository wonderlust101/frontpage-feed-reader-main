'use client';

// The bar at the top of the screen, out of sight until the hero's own ways in have scrolled away (landing.css slides it).

import { useEffect, useRef, type ReactNode } from 'react';
import { usePassed } from '../_hooks/use-passed';

export function StickyBar({ children }: { children: ReactNode }) {
    const bar = useRef<HTMLDivElement>(null);
    const isPassed = usePassed('.landing-pitch');

    // Firefox doesn't scroll to what shows even in part: going back up, the tall last buttons kept their name under the bar.
    // By keyboard only, as a press must not move the page under the mouse.
    useEffect(() => {
        function keepClear({ target }: FocusEvent) {
            const edge = bar.current?.getBoundingClientRect().bottom ?? 0;

            if (target instanceof HTMLElement && target.matches(':focus-visible') && !bar.current?.contains(target) && target.getBoundingClientRect().top < edge)
                target.scrollIntoView({ block: 'nearest' });
        }

        document.addEventListener('focusin', keepClear);

        return () => document.removeEventListener('focusin', keepClear);
    }, []);

    return (
        <div ref={bar} className="landing-gutter landing-sticky" data-shown={isPassed || undefined}>
            {children}
        </div>
    );
}
