// The search's quiet bar when the reader's feeds or categories didn't load, over what it did find: without it, "Nothing
// matches" would be untrue.

import { useState } from 'react';
import { QuietBar, QuietBarButton } from '@/components/feedback/quiet-bar';

interface SearchLoadErrorProps {
    missing: { categories: boolean; feeds: boolean };
    // Settles once the answer is in, good or bad; a good one takes the bar away.
    onTryAgain: () => Promise<unknown>;
}

export function SearchLoadError({ missing, onTryAgain }: SearchLoadErrorProps) {
    const [failed, setFailed] = useState<{ tries: number; at: string } | null>(null);
    const lost = missing.categories && missing.feeds ? 'feeds and categories' : missing.feeds ? 'feeds' : 'categories';
    const found = missing.categories && missing.feeds ? 'pages' : missing.feeds ? 'categories and pages' : 'feeds and pages';

    function tryAgain() {
        const at = new Date().toLocaleTimeString(undefined, { timeStyle: 'short' });

        return onTryAgain().finally(() => setFailed((before) => ({ tries: (before?.tries ?? 0) + 1, at })));
    }

    // Counted from the second, so each answer differs from the last and is read out.
    const answer = failed && (failed.tries > 1 ? `Still a no-show after ${failed.tries} tries.` : `Still a no-show at ${failed.at}${failed.at.endsWith('.') ? '' : '.'}`);

    return (
        <QuietBar
            tone="error"
            icon="search"
            title={<span role="status">{answer ?? `Your ${lost} didn’t show up.`}</span>}
            action={<QuietBarButton label="Try Again" busyLabel="Trying…" onPress={tryAgain} />}
            className="mx-4 my-2"
        >
            You can still search {found}.
        </QuietBar>
    );
}
