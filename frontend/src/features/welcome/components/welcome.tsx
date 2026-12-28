'use client';

// The welcome: a new reader picks moods on page 1 and meets their feeds on page 2, beside a small front page that fills up. It
// follows and saves nothing itself: its caller does, and answers with what went wrong.

import type { DiscoverResponse } from '@frontpage/shared';
import { useEffect, useRef, useState } from 'react';
import { Logo } from '@/components/brand/logo';
import { LoadErrorCard } from '@/components/feedback/load-error-card';
import { Toast } from '@/components/feedback/toast';
import { loadPage } from '@/lib/full-page-load';
import type { Picks } from '../picks';
import { WelcomePages } from './welcome-pages';
import './welcome.css';

export interface WelcomeFailure {
    // "Couldn’t Follow Those Feeds".
    title: string;
    reason: string;
}

interface WelcomeProps {
    readerName: string;
    // Null when the feeds couldn't be loaded.
    discover: DiscoverResponse | null;
    startingPicks: Picks;
    onPicksChange: (picks: Picks) => void;
    // Leaves the page when it works, or answers with what to show.
    onSkip: () => Promise<WelcomeFailure | null>;
}

// Try Again loads the page afresh, so the card has no tries to count.
const UNTRIED = { isBusy: false, failedTries: 0, lastTriedAt: null };

export function Welcome({ readerName, discover, startingPicks, onPicksChange, onSkip }: WelcomeProps) {
    const skipButton = useRef<HTMLButtonElement>(null);
    const [isSkipping, setIsSkipping] = useState(false);
    const [failure, setFailure] = useState<WelcomeFailure | null>(null);

    // Next keeps a page the reader left; when they come back to it, its buttons work again.
    useEffect(() => () => setIsSkipping(false), []);

    // Stays busy when it worked, until the page is gone.
    async function skip() {
        if (isSkipping)
            return;

        setIsSkipping(true);
        setFailure(null);

        const failed = await onSkip();

        if (failed) {
            setIsSkipping(false);
            setFailure(failed);
        }
    }

    function closeFailure() {
        setFailure(null);
        skipButton.current?.focus({ preventScroll: true });
    }

    const problem = failure && (
        <div role="alert" className="welcome-problem">
            <Toast tone="error" lead={failure.title} onRetry={skip} onDismiss={closeFailure}>
                {failure.reason}
            </Toast>
        </div>
    );

    return (
        <div className="welcome">
            <div className="welcome-frame">
                <header className="welcome-top">
                    <Logo size="md" />
                    <button
                        ref={skipButton}
                        type="button"
                        aria-busy={isSkipping || undefined}
                        onClick={skip}
                        className="-mr-2 ml-auto min-h-11 px-2 text-ui font-semibold underline decoration-1 underline-offset-4 hover:decoration-2 aria-busy:cursor-progress"
                    >
                        Skip for Now
                    </button>
                </header>
                {/* Neither <main> has id="main": components.css gives that one room below for a message, which would push the page up. */}
                {discover
                    ? <WelcomePages readerName={readerName} discover={discover} startingPicks={startingPicks} onPicksChange={onPicksChange} problem={problem} />
                    : (
                            <main className="welcome-main">
                                <section className="welcome-moods">
                                    <h1 className="welcome-title">Welcome, {readerName}!</h1>
                                    <LoadErrorCard
                                        what="Your Moods"
                                        line="That’s a hiccup on our side. Try again, or skip for now."
                                        retry={UNTRIED}
                                        onTryAgain={() => loadPage(window.location.href)}
                                        className="mt-12 max-w-160"
                                    />
                                </section>
                                {problem}
                            </main>
                        )}
            </div>
        </div>
    );
}
