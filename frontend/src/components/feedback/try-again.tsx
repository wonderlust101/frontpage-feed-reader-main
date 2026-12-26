// The one yellow button on a state, with what came of it: "Still a no-show." once a try has failed too.

import { useLayoutEffect, useRef, type ComponentProps, type Ref } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { isMotionReduced } from '@/lib/preferences/reduced-motion';
import { tokenEasing } from '@/lib/token-easing';
import type { TryAgainState } from './hooks/use-try-again';

// The line of a state whose own says to try again, once that has failed twice.
export const STILL_FAILING = 'That’s a hiccup on our side, and trying again isn’t helping yet.';

interface TryAgainButtonProps {
    label?: string;
    busyLabel?: string;
    isBusy: boolean;
    // Off for a while (the server asked for a wait).
    isWaiting?: boolean;
    onTryAgain: () => void;
    // Outlined where it stands in a row among other outlined buttons.
    variant?: Extract<ComponentProps<typeof Button>['variant'], 'primary' | 'secondary'>;
    className?: string;
    ref?: Ref<HTMLButtonElement>;
}

// Busy or waiting but never `disabled`, so focus stays on it. Both words share one cell, so its width never changes.
export function TryAgainButton({ label = 'Try Again', busyLabel = 'Trying…', isBusy, isWaiting = false, onTryAgain, variant = 'primary', className = '', ref }: TryAgainButtonProps) {
    return (
        <Button
            ref={ref}
            variant={variant}
            size="grow"
            aria-busy={isBusy || undefined}
            aria-disabled={isWaiting || undefined}
            className={`justify-center aria-disabled:cursor-not-allowed aria-disabled:opacity-40 ${className}`}
            onClick={isBusy || isWaiting ? undefined : onTryAgain}
        >
            <span className="grid justify-items-center">
                <span aria-hidden={isBusy || undefined} className={`[grid-area:1/1] ${isBusy ? 'invisible' : ''}`}>{label}</span>
                <span aria-hidden={!isBusy || undefined} className={`[grid-area:1/1] ${isBusy ? '' : 'invisible'}`}>{busyLabel}</span>
            </span>
        </Button>
    );
}

// Always there, so its first words are read out. It keeps the last try's words while the next one runs.
export function TryAgainNote({ state, className = '' }: { state: TryAgainState; className?: string }) {
    const { failedTries, lastTriedAt } = state;

    return (
        <p role="status" className={`flex items-start gap-2 text-ui text-ink-2 empty:absolute ${className}`}>
            {lastTriedAt && <StillNoShow time={lastTriedAt.toLocaleTimeString(undefined, { timeStyle: 'short' })} tries={failedTries} isShort />}
        </p>
    );
}

// The same in one line, for where room is short. Counted from the second, so each answer differs from the last and is read out.
export function shortNoShow(tries: number, time: string): string {
    return tries > 1 ? `Still a no-show after ${tries} tries.` : `Still a no-show at ${time}${time.endsWith('.') ? '' : '.'}`;
}

// The short answer, its line kept free from the start so nothing under it moves.
export function ShortTryAgainNote({ state }: { state: TryAgainState }) {
    const { failedTries, lastTriedAt } = state;
    const ref = useRise(failedTries);

    return (
        <p role="status" className="min-h-lh text-ui text-ink-2">
            {lastTriedAt && (
                <span ref={ref} className="flex items-start gap-2">
                    <Icon name="error" className="mt-[0.1lh] text-error" />
                    {shortNoShow(failedTries, lastTriedAt.toLocaleTimeString(undefined, { timeStyle: 'short' }))}
                </span>
            )}
        </p>
    );
}

// Each new answer rises in, once.
function useRise(tries: number) {
    const ref = useRef<HTMLSpanElement>(null);
    const lastTry = useRef(0);

    useLayoutEffect(() => {
        if (lastTry.current === tries)
            return;

        lastTry.current = tries;
        ref.current?.animate(
            isMotionReduced() ? { opacity: [0, 1] } : { opacity: [0, 1], translate: ['0 4px', '0 0'] },
            { duration: isMotionReduced() ? 150 : 200, delay: isMotionReduced() ? 0 : 80, easing: tokenEasing('out'), fill: 'backwards' },
        );
    }, [tries]);

    return ref;
}

// The first failure gives the time; a repeat counts the tries and says what to do next. A time like en-CA's "1:13 p.m."
// already ends the sentence.
// `isShort`: where it takes a sentence's place, a repeat leaves the time out so it is never longer than that sentence.
export function StillNoShow({ time, tries, isShort = false }: { time: string; tries: number; isShort?: boolean }) {
    const ref = useRise(tries);

    return (
        <span ref={ref} className="flex min-w-0 items-start gap-2">
            <Icon name="error" className="mt-[0.1lh] text-error" />
            <span>
                <span className="font-semibold text-ink">{isShort && tries > 1 ? shortNoShow(tries, time) : 'Still a no-show.'}</span>{' '}
                {isShort && tries > 1 ? 'Give it a few minutes.' : tries > 1 ? `We’ve tried again ${tries === 2 ? 'twice' : `${tries} times`}, last at ${time}${time.endsWith('.') ? '' : '.'} Give it a few minutes.` : `We tried again at ${time}${time.endsWith('.') ? '' : '.'}`}
            </span>
        </span>
    );
}
