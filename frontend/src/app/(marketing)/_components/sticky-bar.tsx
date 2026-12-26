'use client';

// The bar at the top of the screen, out of sight until the page's own top has scrolled away (landing.css slides it).

import type { ReactNode } from 'react';
import { usePassed } from '../_hooks/use-passed';

export function StickyBar({ children }: { children: ReactNode }) {
    const { ref, isPassed } = usePassed<HTMLSpanElement>();

    return (
        <>
            <span ref={ref} aria-hidden="true" className="landing-top" />
            <div className="landing-gutter landing-sticky" data-shown={isPassed || undefined}>
                {children}
            </div>
        </>
    );
}
