// The unread counts couldn't be read: the articles are all here, and Count Again. In the sidebar and, on a phone, under the
// list's title, where the count would be.

import { use } from 'react';
import { QuietBar, QuietBarButton } from '@/components/feedback/quiet-bar';
import { focusPageHeading } from '../_lib/focus-page-heading';
import { UnreadCountContext } from '../_lib/unread-count';

export function LostCountNote({ className = '' }: { className?: string }) {
    const { countAgain } = use(UnreadCountContext);

    // Once counted the note goes, and its button with it: focus goes to the page's title rather than nowhere.
    async function count() {
        await countAgain();
        requestAnimationFrame(() => focusPageHeading({ href: window.location.pathname, onlyIfLost: true }));
    }

    return (
        <QuietBar icon="count" title="Couldn’t load unread count." action={<QuietBarButton label="Count Again" busyLabel="Counting…" onPress={count} />} className={className}>
            Your articles are all here.
        </QuietBar>
    );
}
