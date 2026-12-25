'use client';

// The stickers on an error page's drawing, pressed on one after another as the page shows, then the plug comes loose. Not
// after a failed Try Again, which draws the page afresh.

import type { ReactNode } from 'react';
import { tokenEasing } from '@/lib/token-easing';
import { useArrival } from './hooks/use-arrival';
import { recentRetry } from './last-retry';

// How much further each starts turned.
const EXTRA_TURNS = [-4, 4, 2];

function pressOn(art: HTMLElement) {
    if (recentRetry())
        return;

    art.querySelectorAll<HTMLElement>('[data-sticker]').forEach((sticker, index) => {
        const tilt = parseFloat(getComputedStyle(sticker).rotate) || 0;
        const delay = index * 70;

        sticker.animate({ scale: [1.12, 1] }, { duration: 600, delay, easing: tokenEasing('press'), fill: 'backwards' });
        sticker.animate({ rotate: [`${tilt + (EXTRA_TURNS[index] ?? 0)}deg`, `${tilt}deg`] }, { duration: 480, delay, easing: tokenEasing('out'), fill: 'backwards' });
        sticker.animate({ opacity: [0, 1] }, { duration: 140, delay, easing: tokenEasing('out'), fill: 'backwards' });
    });

    art.querySelector('[data-sticker="plug"]')?.animate({ translate: ['12px -10px', '0 0'] }, { duration: 260, delay: 420, easing: tokenEasing('out'), fill: 'backwards' });
}

export function StickerArrival({ className, children }: { className: string; children: ReactNode }) {
    const ref = useArrival<HTMLDivElement>(pressOn);

    return <div ref={ref} aria-hidden="true" className={className}>{children}</div>;
}
