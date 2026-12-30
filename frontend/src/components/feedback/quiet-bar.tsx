// A quiet bar: something small is missing and the rest works. What is missing (amber; red for a failure the app shows in red
// elsewhere), what still works, and one thing to do, under the words when short of room (its own width: the sidebar has it too).

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { busyAtLeast } from '@/lib/min-busy';
import { QuietIcon, type QuietIconName } from './quiet-icons';
import { shortNoShow } from './try-again';

interface QuietBarProps {
    tone?: 'warning' | 'error';
    icon: QuietIconName;
    title: ReactNode;
    // What still works.
    children: ReactNode;
    action: ReactNode;
    className?: string;
}

// The one action's look, 44px to press without making the bar taller.
export const QUIET_ACTION = '-my-2.5 inline-flex min-h-11 items-center font-semibold whitespace-nowrap underline decoration-1 underline-offset-4 hover:decoration-2';

export function QuietBar({ tone = 'warning', icon, title, children, action, className = '' }: QuietBarProps) {
    return (
        <div data-quiet-bar className={`@container font-sans text-quiet ${className}`}>
            <div className="flex items-start gap-2.25 rounded-control border-[1.5px] border-quiet-edge bg-workspace px-3 py-2.25 text-ink">
                <QuietIcon name={icon} />
                <div className="flex min-h-8.5 min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2.25 gap-y-1.5">
                    <p className="min-w-0 flex-[1_1_11em] text-ink-2">
                        <b className={`block font-semibold ${tone === 'error' ? 'text-error' : 'text-warning'} @min-[26em]:inline`}>{title}</b> {children}
                    </p>
                    {action}
                </div>
            </div>
        </div>
    );
}

interface QuietBarButtonProps {
    label: string;
    busyLabel: string;
    // Settles once the answer is in, good or bad.
    onPress: () => Promise<unknown>;
}

// Busy but never `disabled`, so focus stays on it. Both words share one cell, so its width never changes.
export function QuietBarButton({ label, busyLabel, onPress }: QuietBarButtonProps) {
    const [isBusy, setIsBusy] = useState(false);

    function press() {
        setIsBusy(true);
        void busyAtLeast(onPress()).finally(() => setIsBusy(false));
    }

    return (
        <button type="button" aria-busy={isBusy || undefined} onClick={isBusy ? undefined : press} className={`${QUIET_ACTION} aria-busy:cursor-progress`}>
            <span className="grid">
                <span aria-hidden={isBusy || undefined} className={`[grid-area:1/1] ${isBusy ? 'invisible' : ''}`}>{label}</span>
                <span aria-hidden={!isBusy || undefined} className={`[grid-area:1/1] ${isBusy ? '' : 'invisible'}`}>{busyLabel}</span>
            </span>
        </button>
    );
}

// How long after a try its failure is said: one that worked has taken the bar away by then.
export const SAY_AFTER_MS = 150;

// A QuietBarButton whose failed tries are read out: on screen only its label changes back.
export function QuietRetryButton({ onPress, ...labels }: QuietBarButtonProps) {
    const [answer, setAnswer] = useState('');
    const failedTries = useRef(0);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

    useEffect(() => () => clearTimeout(timer.current), []);

    function press() {
        const at = new Date().toLocaleTimeString(undefined, { timeStyle: 'short' });

        return onPress().finally(() => {
            timer.current = setTimeout(() => {
                failedTries.current += 1;
                setAnswer(shortNoShow(failedTries.current, at));
            }, SAY_AFTER_MS);
        });
    }

    return (
        <>
            <QuietBarButton {...labels} onPress={press} />
            <span role="status" className="sr-only">{answer}</span>
        </>
    );
}
