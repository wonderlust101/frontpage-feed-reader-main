'use client';

// An error page's Try again and its way on. It logs each error once and never shows any of it; a failed retry says so in
// a line kept from the start, so nothing on the page moves.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MIN_BUSY_MS } from '@/lib/min-busy';
import { recentRetry, rememberRetry, type Retry } from './last-retry';
import { HICCUP } from './state-page';
import { STILL_FAILING, StillNoShow, TryAgainButton } from './try-again';

interface RetryActionsProps {
    error: unknown;
    retry: () => void;
    // The way on (a link), when the page has one.
    children?: ReactNode;
}

type RetryStatus = 'idle' | 'retrying' | 'failed';

// The status line's empty and failed states share one grid cell, so it is always the size of the larger (an unseen sample
// keeps the room the sentence will need, wrapped).
const LINE = 'col-start-1 row-start-1 flex items-start gap-2';
// A fixed string, not a formatted time: the server's locale may differ from the browser's, and the sample must match.
// The sample is the longest the line gets (a repeat failure), so its arrival never moves anything.
const SAMPLE = { time: '12:00 a.m.', tries: 22 };

// An error page's line. A failed retry draws the page afresh, so it reads the tries once; a server render has none.
export function HiccupLine() {
    const [tries] = useState(() => recentRetry()?.tries ?? 0);

    return tries > 1 ? STILL_FAILING : HICCUP;
}

export function RetryActions({ error, retry, children }: RetryActionsProps) {
    const button = useRef<HTMLButtonElement>(null);
    const [mountedRetry] = useState(recentRetry);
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
        const next = { at: new Date(), tries: (attempt?.tries ?? 0) + 1 };

        rememberRetry(next);
        setAttempt({ ...next, after: error });
        setHolding(true);
        retry();
    }

    return (
        <div className="flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center gap-x-5.5 gap-y-2">
                <TryAgainButton ref={button} isBusy={retrying} onTryAgain={retryNow} className="max-sm:w-full" />
                {children}
            </div>
            <div className="grid max-w-[26rem] text-ui text-ink-2">
                <p aria-hidden="true" className={`${LINE} invisible`}>
                    <StillNoShow time={SAMPLE.time} tries={SAMPLE.tries} />
                </p>
                <p role="status" className={LINE}>
                    {status === 'failed' && attempt && announcing && (
                        <StillNoShow time={attempt.at.toLocaleTimeString(undefined, { timeStyle: 'short' })} tries={attempt.tries} />
                    )}
                </p>
            </div>
        </div>
    );
}
