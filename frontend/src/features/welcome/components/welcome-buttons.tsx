// The bar with the welcome's buttons, at the bottom of the screen where the page is longer: what comes above them on smaller
// screens, how far the reader is, and the message when nothing is picked, each in a place of its own.

import { useRef, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { usePinnedHeight } from '@/lib/hooks/use-pinned-height';
import { feedCount } from '../feed-count';
import type { WelcomePage } from '../hooks/use-page-turn';

interface WelcomeButtonsProps {
    page: WelcomePage;
    // The last pick's story, on page 1.
    above: ReactNode;
    // How many feeds Follow would add.
    feeds: number;
    isFollowing: boolean;
    // Whether to say that nothing is picked.
    needsPick: boolean;
    // A message about something that failed, which never covers the buttons.
    problem: ReactNode;
    onBack: () => void;
    // See My Feeds or Follow, whichever the page has.
    onGoOn: (button: HTMLElement) => void;
}

// As high as every button, and higher only when large text wraps its label.
const BUTTON = 'h-auto! min-h-11 justify-center py-1';

export function WelcomeButtons({ page, above, feeds, isFollowing, needsPick, problem, onBack, onGoOn }: WelcomeButtonsProps) {
    const bar = useRef<HTMLDivElement>(null);
    const isOnFeeds = page === 'feeds';

    // What the keyboard lands on scrolls clear of it.
    usePinnedHeight(bar, '--welcome-bar-h');

    return (
        <div ref={bar} className="welcome-bar">
            {!isOnFeeds && above}
            <div className="welcome-buttons">
                {isOnFeeds && (
                    <Button variant="secondary" className={BUTTON} onClick={onBack}>
                        Back
                    </Button>
                )}
                <Button
                    key={page}
                    aria-busy={isFollowing || undefined}
                    className={`${BUTTON} welcome-go ${isOnFeeds ? 'welcome-follow' : ''}`}
                    onClick={(event) => onGoOn(event.currentTarget)}
                >
                    {isOnFeeds ? followLabel(feeds, isFollowing) : 'See My Feeds'}
                    <Icon name="forward" />
                </Button>
                <span className="welcome-where text-meta text-muted">{isOnFeeds ? 2 : 1} of 2</span>
                {needsPick && (
                    <p role="alert" className="welcome-need text-ui font-semibold text-error">
                        Pick at least one, or skip for now.
                    </p>
                )}
            </div>
            {problem}
        </div>
    );
}

function followLabel(feeds: number, isFollowing: boolean): string {
    if (isFollowing)
        return 'Following…';

    return feeds === 0 ? 'Follow Feeds' : `Follow ${feedCount(feeds).replace('feed', 'Feed')}`;
}
