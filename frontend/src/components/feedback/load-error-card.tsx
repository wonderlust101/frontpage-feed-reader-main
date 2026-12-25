// The card for something that didn't load: "Your Articles Didn't Show Up", why, Try Again and, once that has failed too,
// how often and when. What it holds below (rows that failed, the parts by name) is its caller's.

import type { ReactNode } from 'react';
import type { TryAgainState } from './hooks/use-try-again';
import { CloudSticker, StateCard } from './state-card';
import { TiltedLabel } from './tilted-label';
import { TryAgainButton, TryAgainNote } from './try-again';

interface LoadErrorCardProps {
    // What didn't load: "Your Articles", or "Frontpage" when nothing did, which is told bigger.
    what: string;
    size?: 'card' | 'page';
    label?: string;
    // h1 where the error is the whole page; else it sits under the page's own h1.
    headingAs?: 'h1' | 'h2';
    line: string;
    retry: TryAgainState;
    onTryAgain: () => void;
    children?: ReactNode;
    className?: string;
}

export function LoadErrorCard({ what, size = 'card', label = 'Didn’t Load', headingAs: Heading = 'h2', line, retry, onTryAgain, children, className }: LoadErrorCardProps) {
    return (
        <StateCard label={<TiltedLabel>{label}</TiltedLabel>} sticker={<CloudSticker />} className={className}>
            <div className="flex flex-col items-start gap-3">
                {/* Only what failed and why is announced; the button's busy word stays out of the live region. */}
                <div role="alert" className="flex flex-col gap-3 @min-[36em]:pr-32">
                    <Heading className={`${size === 'page' ? 'type-state-page' : 'type-state-card'} text-balance @min-[21em]:pr-17 @min-[36em]:pr-0`}>
                        {what} <span className="whitespace-nowrap">Didn&rsquo;t Show Up</span>
                    </Heading>
                    <p className="text-ink-2 @min-[28em]:pr-17 @min-[36em]:pr-0">{line}</p>
                </div>
                <TryAgainButton isBusy={retry.isBusy} onTryAgain={onTryAgain} className="w-full @min-[36em]:w-auto" />
                <TryAgainNote state={retry} />
            </div>
            {children}
        </StateCard>
    );
}
