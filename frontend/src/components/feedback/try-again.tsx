// The one yellow button on an error, with what came of it: "Still a no-show." once a try has failed too.

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import type { TryAgainState } from './hooks/use-try-again';

interface TryAgainButtonProps {
    isBusy: boolean;
    onTryAgain: () => void;
    className?: string;
}

// Busy but never disabled, so focus stays on it. Both words share one cell, so its width never changes.
export function TryAgainButton({ isBusy, onTryAgain, className = '' }: TryAgainButtonProps) {
    return (
        <Button size="grow" aria-busy={isBusy || undefined} className={`justify-center ${className}`} onClick={isBusy ? undefined : onTryAgain}>
            <span className="grid justify-items-center">
                <span aria-hidden={isBusy || undefined} className={`[grid-area:1/1] ${isBusy ? 'invisible' : ''}`}>Try Again</span>
                <span aria-hidden={!isBusy || undefined} className={`[grid-area:1/1] ${isBusy ? '' : 'invisible'}`}>Trying…</span>
            </span>
        </Button>
    );
}

// Always there, so its first words are read out. It keeps the last try's words while the next one runs.
export function TryAgainNote({ state, className = '' }: { state: TryAgainState; className?: string }) {
    const { failedTries, lastTriedAt } = state;

    return (
        <p role="status" className={`flex items-start gap-2 text-ui text-ink-2 empty:absolute ${className}`}>
            {lastTriedAt && <StillNoShow time={lastTriedAt.toLocaleTimeString(undefined, { timeStyle: 'short' })} tries={failedTries} />}
        </p>
    );
}

// The first failure gives the time; a repeat counts the tries and says what to do next.
export function StillNoShow({ time, tries }: { time: string; tries: number }) {
    return (
        <>
            <Icon name="error" className="mt-[0.1lh] text-error" />
            <span>
                <span className="font-semibold text-ink">Still a no-show.</span>{' '}
                {tries > 1 ? `We’ve tried again ${tries} times, last at ${time}. Give it a few minutes.` : `We tried again at ${time}.`}
            </span>
        </>
    );
}
