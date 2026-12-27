'use client';

// The bar at the top of the screen, out of sight until the hero's own ways in have scrolled away (landing.css slides it).

import type { ReactNode } from 'react';
import { usePassed } from '../_hooks/use-passed';

export function StickyBar({ children }: { children: ReactNode }) {
    const isPassed = usePassed('.landing-pitch');

    return (
        <div className="landing-gutter landing-sticky" data-shown={isPassed || undefined}>
            {children}
        </div>
    );
}
