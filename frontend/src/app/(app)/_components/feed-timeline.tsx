// A broken feed's line: solid green while it worked, a mark where it stopped, dashed since. The badges under it say when.

import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { useArrival } from '@/components/feedback/hooks/use-arrival';
import { tokenEasing } from '@/lib/token-easing';
import type { ProblemTone } from '../_lib/feed-status';

const END = 'size-4 flex-none rounded-full bg-success forced-colors:bg-[CanvasText]';

const AMBER_BADGE = 'border-2 border-warning text-warning';

const BADGES = {
    worked: { icon: 'mark-read', look: 'border-2 border-success text-success' },
    unreachable: { icon: 'cloud-off', look: AMBER_BADGE },
    passing: { icon: 'refresh', look: AMBER_BADGE },
    failed: { icon: 'error', look: 'border-[1.5px] border-muted text-ink [&>svg]:text-error' },
} as const;

const AMBER_DISC = 'border-control-edge bg-workspace text-warning';

const DISCS = {
    unreachable: { icon: 'cloud-off', look: AMBER_DISC },
    passing: { icon: 'refresh', look: AMBER_DISC },
    back: { icon: 'mark-read', look: 'border-on-field bg-field-lemon text-on-field' },
} as const;

// The feed is back: the line's last stretch runs on to its end, and the end dot shows as it gets there.
function reachTheEnd(line: HTMLElement) {
    const easing = tokenEasing('out');

    line.querySelector('[data-since]')?.animate({ scale: ['0 1', '1 1'] }, { duration: 400, easing });
    line.querySelector('[data-end]')?.animate({ opacity: [0, 1] }, { duration: 150, delay: 300, easing, fill: 'backwards' });
}

// `back`: green all the way.
export function FeedTimeline({ state, className = '' }: { state: ProblemTone | 'back'; className?: string }) {
    const since = { unreachable: 'border-dashed border-warning', passing: 'border-dashed border-warning', failed: 'border-dashed border-error', back: 'border-success' }[state];
    const ref = useArrival<HTMLDivElement>((line) => {
        if (state === 'back')
            reachTheEnd(line);
    });

    return (
        <div ref={ref} aria-hidden="true" className={`flex max-w-155 items-center ${className}`}>
            <span className={END} />
            <span className="flex-[1.3] border-t-3 border-success" />
            {state === 'failed' ? (
                <Icon name="error" className="mx-1.25 size-10.5 text-error @min-[36em]:size-12.5" />
            ) : (
                <span className={`mx-2 grid size-10.5 flex-none -rotate-8 place-items-center rounded-full border-[2.5px] @min-[36em]:size-12.5 ${DISCS[state].look}`}>
                    <Icon name={DISCS[state].icon} className="size-[55%]" />
                </span>
            )}
            <span data-since className={`flex-1 origin-left border-t-3 ${since}`} />
            <span data-end className={state === 'back' ? END : `size-4 flex-none rounded-full border-[2.5px] ${since}`} />
        </div>
    );
}

export function TimelineBadge({ tone, children }: { tone: ProblemTone | 'worked'; children: ReactNode }) {
    const { icon, look } = BADGES[tone];

    return (
        <span className={`inline-flex min-h-8 max-w-full items-center gap-[0.35em] rounded-full py-[0.1em] pr-[0.8em] pl-[0.5em] text-meta font-semibold ${look}`}>
            <Icon name={icon} className="size-[1.2em]" />
            {children}
        </span>
    );
}
