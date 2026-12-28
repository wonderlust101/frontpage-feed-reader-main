// The bar with the welcome's buttons, at the bottom of the screen where the page is longer: what comes above them on smaller
// screens, how far the reader is, and the message when nothing is picked, each in a place of its own.

import { useRef, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { usePinnedHeight } from '@/lib/hooks/use-pinned-height';

interface WelcomeButtonsProps {
    // The last pick's story, on page 1.
    above?: ReactNode;
    // What to say when the reader presses on with nothing picked.
    needsPick: boolean;
    // A message about something that failed, which never covers the buttons.
    problem: ReactNode;
    onSeeFeeds: () => void;
}

// As high as every button, and higher only when large text wraps its label.
const BUTTON = 'h-auto! min-h-11 justify-center py-1';

export function WelcomeButtons({ above, needsPick, problem, onSeeFeeds }: WelcomeButtonsProps) {
    const bar = useRef<HTMLDivElement>(null);

    // What the keyboard lands on scrolls clear of it.
    usePinnedHeight(bar, '--welcome-bar-h');

    return (
        <div ref={bar} className="welcome-bar">
            {above}
            <div className="welcome-buttons">
                <Button className={`${BUTTON} welcome-go`} onClick={onSeeFeeds}>
                    See My Feeds
                    <Icon name="forward" />
                </Button>
                <span className="welcome-where text-meta text-muted">1 of 2</span>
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
