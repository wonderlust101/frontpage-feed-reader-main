// The search's quiet row when the feeds didn't load, over what it did find: without it, "Nothing matches" would be untrue.

import type { TryAgainState } from '@/components/feedback/hooks/use-try-again';
import { TiltedLabel } from '@/components/feedback/tilted-label';
import { StillNoShow, TryAgainButton } from '@/components/feedback/try-again';

export function SearchLoadError({ retry, onTryAgain }: { retry: TryAgainState; onTryAgain: () => void }) {
    return (
        <div className="mb-1 flex flex-wrap items-center gap-x-4 border-b-[1.5px] border-dashed border-edge px-4 pt-1 pb-2 max-sm:justify-between">
            <div>
                <TiltedLabel size="flat">Didn’t Load</TiltedLabel>
            </div>
            <div className="min-w-0 max-sm:order-last max-sm:basis-full sm:flex-1">
                <p className="type-title leading-snug font-bold">Your Feeds Didn’t Show Up</p>
                {/* The answer to a failed try takes the sentence's place, so the results under it don't move. */}
                <p role="status" className="flex items-start gap-1.5 text-meta text-ink-2 [&>svg]:size-4">
                    {retry.lastTriedAt ? <StillNoShow time={retry.lastTriedAt.toLocaleTimeString(undefined, { timeStyle: 'short' })} tries={1} /> : 'So we couldn’t search them.'}
                </p>
            </div>
            <TryAgainButton variant="quiet" isBusy={retry.isBusy} onTryAgain={onTryAgain} />
        </div>
    );
}
