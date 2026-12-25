// A broken feed's line: solid green while it worked, a mark where it stopped, dashed since. The badges under it say when.

import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';

type BadgeTone = 'worked' | 'passing' | 'failed';

const END = 'size-4 flex-none rounded-full bg-success forced-colors:bg-[CanvasText]';

const BADGES = {
    worked: { icon: 'mark-read', look: 'border-2 border-success text-success' },
    passing: { icon: 'cloud-off', look: 'border-2 border-ink text-ink' },
    failed: { icon: 'error', look: 'border-[1.5px] border-muted text-ink [&>svg]:text-error' },
} as const;

// `passing`: the problem may pass by itself, so it is marked in lemon and ink, not red. `back`: green all the way.
export function FeedTimeline({ state, className = '' }: { state: 'passing' | 'failed' | 'back'; className?: string }) {
    const since = { passing: 'border-dashed border-muted', failed: 'border-dashed border-error', back: 'border-success' }[state];

    return (
        <div aria-hidden="true" className={`flex max-w-155 items-center ${className}`}>
            <span className={END} />
            <span className="flex-[1.3] border-t-3 border-success" />
            {state === 'failed' ? (
                <Icon name="error" className="mx-1.25 size-10.5 text-error @min-[36em]:size-12.5" />
            ) : (
                <span className="mx-2 grid size-10.5 flex-none -rotate-8 place-items-center rounded-full border-[2.5px] border-on-field bg-field-lemon text-on-field @min-[36em]:size-12.5">
                    <Icon name={state === 'back' ? 'mark-read' : 'cloud-off'} className="size-[55%]" />
                </span>
            )}
            <span className={`flex-1 border-t-3 ${since}`} />
            <span className={state === 'back' ? END : `size-4 flex-none rounded-full border-[2.5px] ${since}`} />
        </div>
    );
}

export function TimelineBadge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
    const { icon, look } = BADGES[tone];

    return (
        <span className={`inline-flex min-h-8 max-w-full items-center gap-[0.35em] rounded-full py-[0.1em] pr-[0.8em] pl-[0.5em] text-meta font-semibold ${look}`}>
            <Icon name={icon} className="size-[1.2em]" />
            {children}
        </span>
    );
}
