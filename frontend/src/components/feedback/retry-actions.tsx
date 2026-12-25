'use client';

// An error page's Try again and its way on. It logs each error once and never shows any of it; a failed retry says so in
// a line kept from the start, and the busy label shares the button's cell, so nothing on the page moves.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';

interface RetryActionsProps {
    error: unknown;
    retry: () => void;
    // The way on (a link), when the page has one.
    children?: ReactNode;
}

type RetryStatus = 'idle' | 'retrying' | 'failed';

// Each pair of alternatives shares one grid cell, so its box is always the size of the larger: the button's two labels,
// and the status line's empty and failed states (an unseen sample keeps the room the sentence will need, wrapped).
const LABEL = 'col-start-1 row-start-1 inline-flex items-center gap-2';
const LINE = 'col-start-1 row-start-1 flex items-start gap-1.5';
// A fixed string, not a formatted time: the server's locale may differ from the browser's, and the sample must match.
// The sample is the longest the line gets (a repeat failure), so its arrival never moves anything.
const SAMPLE = { time: '12:00 a.m.', tries: 22 };

// A retry that fails comes back in a blink, so the busy label holds this long: long enough to read, and a second click
// within it does nothing.
const MIN_BUSY_MS = 600;

interface Retry {
    at: Date;
    tries: number;
}

// The last Try again, kept outside the page: a retry that fails makes the error boundary draw a fresh error page, which
// reads it. Only a browser click sets it, so a server render always starts idle.
let lastRetry: (Retry & { path: string }) | null = null;

// shortcut: any error on the same address within 30 s of a click reads as that retry failing; a real "retry done" signal
// from Next would replace this.
const RETRY_WINDOW_MS = 30_000;

function recentRetry(): Retry | null {
    const recent = lastRetry && lastRetry.path === window.location.pathname && Date.now() - lastRetry.at.getTime() < RETRY_WINDOW_MS;

    return recent ? lastRetry : null;
}

// Whether this page was drawn because a retry failed: the page then skips its arrival, which would replay on each try.
export function mountedAfterRetry(): boolean {
    return typeof window !== 'undefined' && recentRetry() !== null;
}

export function RetryActions({ error, retry, children }: RetryActionsProps) {
    const button = useRef<HTMLButtonElement>(null);
    const [mountedRetry] = useState(() => (typeof window === 'undefined' ? null : recentRetry()));
    // A page drawn after a failed retry starts from that retry; its error is never the `undefined` it is compared with.
    const [attempt, setAttempt] = useState<(Retry & { after: unknown }) | null>(() => mountedRetry && { ...mountedRetry, after: undefined });
    const [holding, setHolding] = useState(() => mountedRetry !== null && Date.now() - mountedRetry.at.getTime() < MIN_BUSY_MS);
    // A status region that arrives with its text already in it isn't read out, so the text waits one tick.
    const [announcing, setAnnouncing] = useState(false);
    // retry() returns nothing to wait on: a retry that fails arrives as a new error (on this page or a fresh one), and one
    // that works replaces this page. So the error on screen at the click tells the states apart.
    const status: RetryStatus = attempt === null ? 'idle' : attempt.after === error || holding ? 'retrying' : 'failed';
    const retrying = status === 'retrying';

    // Next logs server errors with their digest; this puts the browser's own crashes in its console too.
    useEffect(() => console.error(error), [error]);

    useEffect(() => {
        const timer = setTimeout(() => setAnnouncing(true));

        // The fresh page took the focus away from the button that was pressed; give it back.
        if (mountedRetry && (document.activeElement === null || document.activeElement === document.body))
            button.current?.focus();

        return () => clearTimeout(timer);
    }, [mountedRetry]);

    useEffect(() => {
        if (!holding || !attempt)
            return;

        const timer = setTimeout(() => setHolding(false), MIN_BUSY_MS - (Date.now() - attempt.at.getTime()));

        return () => clearTimeout(timer);
    }, [holding, attempt]);

    function retryNow() {
        if (retrying)
            return;

        const next = { at: new Date(), tries: (attempt?.tries ?? 0) + 1 };

        lastRetry = { ...next, path: window.location.pathname };
        setAttempt({ ...next, after: error });
        setHolding(true);
        retry();
    }

    return (
        <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                {/* aria-disabled, not disabled: a disabled button drops the keyboard focus to the page's top. */}
                <Button ref={button} onClick={retryNow} aria-disabled={retrying || undefined} aria-busy={retrying || undefined}>
                    <span className="grid justify-items-center">
                        <span className={`${LABEL} ${retrying ? 'invisible' : ''}`}>Try Again</span>
                        <span className={`${LABEL} ${retrying ? '' : 'invisible'}`}>
                            {/* Spins only while shown: a hidden animation still runs. */}
                            <Icon name="loading" className={retrying ? 'motion-safe:animate-spin' : undefined} />
                            Trying Again…
                        </span>
                    </span>
                </Button>
                {children}
            </div>
            <div className="grid text-ui text-ink-2">
                <p aria-hidden="true" className={`${LINE} invisible`}>
                    <StillNotWorking time={SAMPLE.time} tries={SAMPLE.tries} />
                </p>
                <p role="status" className={LINE}>
                    {status === 'failed' && attempt && announcing && (
                        <StillNotWorking time={attempt.at.toLocaleTimeString(undefined, { timeStyle: 'short' })} tries={attempt.tries} />
                    )}
                </p>
            </div>
        </div>
    );
}

// The first failure gives the time; a repeat counts the tries and says what to do next.
function StillNotWorking({ time, tries }: { time: string; tries: number }) {
    return (
        <>
            <Icon name="error" size="inline" className="mt-[0.2lh] flex-none text-error" />
            <span>
                <span className="font-semibold text-ink">Still not working.</span>{' '}
                {tries > 1 ? `We’ve tried again ${tries} times, last at ${time}. Give it a few minutes.` : `We tried again at ${time}.`}
            </span>
        </>
    );
}
