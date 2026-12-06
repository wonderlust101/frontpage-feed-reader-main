// A broken feed replaced from the add-feed dialog, once it has closed: the old feed is unsubscribed (its toast offers
// Undo outside the modal), and a reader still on its page lands on the new feed's heading.

import type { Route } from 'next';
import { readerFeedHref } from '@/lib/routes';
import type { ReaderLibrary } from '../_hooks/use-reader-library';
import { focusPageHeading } from './focus-page-heading';

// `isReading`: the reader opened a feed from the dialog (Start reading), so where they are is their choice.
export interface FeedReplace { oldSubscriptionId: string; newFeedId: string; isReading: boolean }

export async function replaceFeed(replace: FeedReplace, subscriptions: Pick<ReaderLibrary['subscriptions'], 'state' | 'unsubscribe'>, goTo: (href: Route) => void) {
    const feeds = subscriptions.state.subscriptions;
    const old = feeds.find((feed) => feed.id === replace.oldSubscriptionId);
    const added = feeds.find((feed) => feed.feedId === replace.newFeedId);

    // The new feed must still be followed: its Undo may have run while the dialog closed.
    if (!old || !added || !(await subscriptions.unsubscribe([old])))
        return;

    // Read after the request: the reader may have moved on meanwhile.
    if (replace.isReading || window.location.pathname !== readerFeedHref(old.feedId))
        return;

    goTo(readerFeedHref(added.feedId));
    focusPageHeading({ href: readerFeedHref(added.feedId), title: added.title }, performance.now() + 1_000);
}
