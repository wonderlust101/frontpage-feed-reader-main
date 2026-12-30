// The search's quiet bar when the reader's feeds or categories didn't load, over what it did find: without it, "Nothing
// matches" would be untrue.

import { useEffect, useRef, useState } from 'react';
import { QuietBar, QuietBarButton, SAY_AFTER_MS } from '@/components/feedback/quiet-bar';

export interface MissingLists { categories: boolean; feeds: boolean }

export const lostWords = ({ categories, feeds }: MissingLists, joint: 'and' | 'or') => (categories && feeds ? `feeds ${joint} categories` : feeds ? 'feeds' : 'categories');

interface SearchLoadErrorProps {
    missing: MissingLists;
    // Settles once the answer is in, good or bad; a good one takes the bar away.
    onTryAgain: () => Promise<unknown>;
}

export function SearchLoadError({ missing, onTryAgain }: SearchLoadErrorProps) {
    const [failedTries, setFailedTries] = useState(0);
    const lost = lostWords(missing, 'and');
    const found = missing.categories && missing.feeds ? 'pages' : missing.feeds ? 'categories and pages' : 'feeds and pages';

    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

    useEffect(() => () => clearTimeout(timer.current), []);

    // A moment later: a try that worked has taken the bar away by then.
    const tryAgain = () => onTryAgain().finally(() => {
        timer.current = setTimeout(() => setFailedTries((tries) => tries + 1), SAY_AFTER_MS);
    });

    return (
        <QuietBar
            tone="error"
            icon="search"
            title={(
                <span role="status">
                    Your {lost} {failedTries > 0 && 'still '}didn’t show up.
                    {/* Unseen, so each failure is news to a screen reader. */}
                    {failedTries > 1 && <span className="sr-only"> Tried {failedTries} times.</span>}
                </span>
            )}
            action={<QuietBarButton label="Try Again" busyLabel="Trying…" onPress={tryAgain} />}
            className="mx-4 my-2"
        >
            You can still search {found}.
        </QuietBar>
    );
}
