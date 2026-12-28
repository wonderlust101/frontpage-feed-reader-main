'use client';

// The welcome: a new reader picks moods on page 1 and meets their feeds on page 2, beside a small front page that fills up. It
// follows and saves nothing itself: its caller does, and answers with what went wrong.

import { useEffect, useState } from 'react';
import { Logo } from '@/components/brand/logo';
import { LoadErrorCard } from '@/components/feedback/load-error-card';
import { Toast } from '@/components/feedback/toast';
import { loadPage } from '@/lib/full-page-load';
import type { Picks } from '../picks';
import { WelcomePages } from './welcome-pages';
import type { WelcomeDiscover } from '../welcome-discover';
import './welcome.css';

export interface WelcomeFailure {
    // "Couldn’t Follow Those Feeds".
    title: string;
    reason: string;
}

interface WelcomeProps {
    readerName: string;
    // Null when the feeds couldn't be loaded.
    discover: WelcomeDiscover | null;
    startingPicks: Picks;
    onPicksChange: (picks: Picks) => void;
    // Both leave the page when they work, or answer with what to show.
    onFollow: (feedIds: string[]) => Promise<WelcomeFailure | null>;
    onSkip: () => Promise<WelcomeFailure | null>;
}

type Way = 'follow' | 'skip';

interface Failed extends WelcomeFailure {
    // The one that was pressed: Try Again presses it once more, and closing the message goes back to it.
    button: HTMLElement;
}

// Try Again loads the page afresh, so the card has no tries to count.
const UNTRIED = { isBusy: false, failedTries: 0, lastTriedAt: null };

export function Welcome({ readerName, discover, startingPicks, onPicksChange, onFollow, onSkip }: WelcomeProps) {
    const [leaving, setLeaving] = useState<Way | null>(null);
    const [failed, setFailed] = useState<Failed | null>(null);

    // Next keeps a page the reader left; when they come back to it, its buttons work again.
    useEffect(() => () => setLeaving(null), []);

    // The pressed button stays busy when it worked, until the page is gone; another press meanwhile does nothing.
    async function leave(way: Way, send: () => Promise<WelcomeFailure | null>, button: HTMLElement) {
        if (leaving)
            return;

        setLeaving(way);
        setFailed(null);

        const failure = await send();

        if (failure) {
            setLeaving(null);

            // The browser's Back can't be held off: a message whose button left with its page isn't shown.
            if (button.isConnected)
                setFailed({ ...failure, button });
        }
    }

    function closeFailed() {
        setFailed(null);
        failed?.button.focus({ preventScroll: true });
    }

    function tryAgain() {
        closeFailed();
        failed?.button.click();
    }

    const problem = failed && (
        <div role="alert" className="welcome-problem">
            <Toast tone="error" lead={failed.title} onRetry={tryAgain} onDismiss={closeFailed}>
                {failed.reason}
            </Toast>
        </div>
    );

    return (
        <div className="welcome">
            <div className="welcome-frame">
                <header className="welcome-top">
                    <Logo size="md" />
                    <button
                        type="button"
                        aria-busy={leaving === 'skip' || undefined}
                        onClick={(event) => void leave('skip', onSkip, event.currentTarget)}
                        className="-mr-2 ml-auto min-h-11 px-2 text-ui font-semibold underline decoration-1 underline-offset-4 hover:decoration-2 aria-busy:cursor-progress"
                    >
                        Skip for Now
                    </button>
                </header>
                {/* Neither <main> has id="main": components.css gives that one room below for a message, which would push the page up. */}
                {discover ? (
                    <WelcomePages
                        readerName={readerName}
                        discover={discover}
                        startingPicks={startingPicks}
                        onPicksChange={onPicksChange}
                        onFollow={(feedIds, button) => void leave('follow', () => onFollow(feedIds), button)}
                        isFollowing={leaving === 'follow'}
                        isLeaving={leaving !== null}
                        problem={problem}
                        onTurned={() => setFailed(null)}
                    />
                ) : (
                    <main className="welcome-main">
                        <section className="welcome-moods">
                            <h1 tabIndex={-1} className="welcome-title">Welcome, {readerName}!</h1>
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
