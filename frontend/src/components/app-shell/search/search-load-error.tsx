// The search's quiet bar when the feeds didn't load, over what it did find: without it, "Nothing matches" would be untrue.

import { useState } from 'react';
import { QuietBar, QuietBarButton } from '@/components/feedback/quiet-bar';

// `onTryAgain` settles once the answer is in, good or bad; a good one takes the bar away.
export function SearchLoadError({ onTryAgain }: { onTryAgain: () => Promise<unknown> }) {
    const [lastTriedAt, setLastTriedAt] = useState<string | null>(null);

    function tryAgain() {
        const time = new Date().toLocaleTimeString(undefined, { timeStyle: 'short' });

        return onTryAgain().finally(() => setLastTriedAt(time));
    }

    return (
        <QuietBar
            tone="error"
            icon="search"
            title={<span role="status">{lastTriedAt ? `Still a no-show at ${lastTriedAt}${lastTriedAt.endsWith('.') ? '' : '.'}` : 'Your feeds didn’t show up.'}</span>}
            action={<QuietBarButton label="Try Again" busyLabel="Trying…" onPress={tryAgain} />}
            className="mx-4 my-2"
        >
            You can still search categories and pages.
        </QuietBar>
    );
}
