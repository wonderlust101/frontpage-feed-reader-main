// The card for something that didn't load: "Your Articles Didn't Show Up", why and Try Again. Once that has failed too, how
// often and when takes the why's place, so nothing moves. What it holds below (rows that failed, the parts by name) is its caller's.

import type { ReactNode } from 'react';
import { tokenEasing } from '@/lib/token-easing';
import { useArrival } from './hooks/use-arrival';
import type { TryAgainState } from './hooks/use-try-again';
import { CloudSticker, StateCard } from './state-card';
import { TiltedLabel } from './tilted-label';
import { TryAgainButton, TryAgainNote } from './try-again';

interface LoadErrorCardProps {
    // What didn't load: "Your Articles", or "Frontpage" when nothing did, which is told bigger.
    what: string;
    size?: 'card' | 'page';
    label?: string;
    line: string;
    // The line says to reconnect: it stays, as waiting a few minutes won't help.
    isOffline?: boolean;
    retry: TryAgainState;
    onTryAgain: () => void;
    children?: ReactNode;
    className?: string;
}

// The label and the cloud are pressed onto the card as it lands, without a bounce: the rows below have that.
function pressOn(card: HTMLElement) {
    const easing = tokenEasing('out');

    card.querySelector('[data-state-label] > *')?.animate({ scale: [1.12, 1] }, { duration: 200, delay: 60, easing, fill: 'backwards' });
    card.querySelector('[data-cloud]')?.animate({ opacity: [0, 1], scale: [1.12, 1], rotate: ['14deg', '8deg'] }, { duration: 240, delay: 100, easing, fill: 'backwards' });
}

// The why and the answer share one cell, clear of the cloud.
const WHY = 'col-start-1 row-start-2 @min-[28em]:pr-17 @min-[36em]:pr-32';

export function LoadErrorCard({ what, size = 'card', label = 'Didn’t Load', line, isOffline = false, retry, onTryAgain, children, className }: LoadErrorCardProps) {
    const ref = useArrival<HTMLElement>(pressOn);

    // data-load-error: what loads in its place fades in (template.tsx).
    return (
        <StateCard ref={ref} data-load-error label={<TiltedLabel>{label}</TiltedLabel>} sticker={<CloudSticker />} className={className}>
            <div className="grid grid-cols-[minmax(0,1fr)] justify-items-start gap-3">
                {/* Only what failed and why is announced; the button's busy word stays out of the live region. */}
                <div role="alert" className="contents">
                    <h2 className={`${size === 'page' ? 'type-state-page' : 'type-state-card'} text-balance @min-[21em]:pr-17 @min-[36em]:pr-32`}>
                        {what} <span className="whitespace-nowrap">Didn&rsquo;t Show Up</span>
                    </h2>
                    <p className={`${WHY} text-ink-2 ${retry.lastTriedAt && !isOffline ? 'invisible' : ''}`}>{line}</p>
                </div>
                <TryAgainNote state={retry} className={`${WHY} ${isOffline ? 'invisible' : ''}`} />
                <TryAgainButton isBusy={retry.isBusy} onTryAgain={onTryAgain} className="w-full @min-[36em]:w-auto" />
            </div>
            {children}
        </StateCard>
    );
}
