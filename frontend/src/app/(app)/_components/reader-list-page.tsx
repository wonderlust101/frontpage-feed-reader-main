'use client';

// A signed-in reader's list page, in the shared frame: its ⋯ menu, and on a feed's page the feed's health in the header,
// then a broken feed's problem box (Retry, Unsubscribe, a new address) or a quiet feed's note.

import type { Subscription } from '@frontpage/shared';
import { useQuery } from '@tanstack/react-query';
import { use, useEffect, useRef, useState } from 'react';
import { useOnline } from '@/lib/hooks/use-online';
import { isWebUrl } from '@/lib/web-url';
import { useCanonicalAddress } from '../_hooks/use-canonical-address';
import { useRetryFeed } from '../_hooks/use-retry-feed';
import { feedStatus, type FeedStatus } from '../_lib/feed-status';
import { useLibrarySource } from '../_lib/library-source';
import { useSidebarStore } from '../_lib/sidebar-store';
import { AddFeedContext } from './add-feed';
import { FeedProblemBox } from './feed-problem-box';
import { ListFrame, type ListPageProps } from './list-frame';
import { PageMenu } from './page-menu';
import { PageRename } from './page-rename';
import { QuietNote } from './quiet-note';

export function ReaderListPage(props: ListPageProps) {
    const { scope } = props;
    const source = useLibrarySource();
    const online = useOnline();
    const boxRef = useRef<HTMLElement>(null);
    const sidebarStore = useSidebarStore();
    const openAddFeed = use(AddFeedContext);

    useCanonicalAddress(scope, null);

    const { data: subscriptions } = useQuery(source.subscriptions);
    const subscription = scope.kind === 'feed' ? subscriptions?.subscriptions.find((entry) => entry.feedId === scope.id) : undefined;
    const status = subscription ? feedStatus(subscription) : null;
    // A snapshot, not derived data: after recovery the broken status no longer exists to derive from. Keyed on the
    // subscription, which keeps its identity until its data changes; the status is a new object on every render.
    const [lastBroken, setLastBroken] = useState<{ from: Subscription; status: FeedStatus } | null>(null);

    if (subscription && status && status.kind !== 'stale' && lastBroken?.from !== subscription)
        setLastBroken({ from: subscription, status });

    // Retry is only offered in the box, which shows only with a subscription.
    const retry = useRetryFeed(subscription?.id ?? '');
    // The box stays after a retry works ("Back working") until the feed breaks again; a quiet feed has none. Offline, the
    // strip takes its place: nothing about the feed can be checked until the reader is back.
    const problemBoxShown = online && subscription !== undefined && ((status !== null && status.kind !== 'stale') || retry.state.kind === 'recovered');
    // A quiet feed works: its note says so, never beside the box, whose "This feed is back." already does.
    const quietShown = online && subscription !== undefined && status?.kind === 'stale' && !problemBoxShown;
    const retryShown = problemBoxShown && status?.offersRetry;
    const retrySettled = retry.state.kind !== 'idle' && retry.state.kind !== 'retrying';
    const hadRetry = useRef(retryShown);

    // A retry's answer can remove Retry ("Back working", or Retry can't help any more), dropping its focus: the box takes it,
    // unless the reader moved on outside it. Only as it happens: a hidden page shown again re-runs this, and must not.
    useEffect(() => {
        if (retryShown) {
            hadRetry.current = true;

            return;
        }

        if (!hadRetry.current || !retrySettled)
            return;

        hadRetry.current = false;

        const box = boxRef.current;
        const active = document.activeElement;

        if (box && (active === null || active === document.body || box.contains(active)))
            box.focus();
    }, [retryShown, retrySettled]);

    // The button goes with the card, so focus moves to the page's title.
    function closeBackCard() {
        // Beside the card on this page, not in the pages Next keeps hidden.
        boxRef.current?.parentElement?.querySelector<HTMLElement>('h1')?.focus();
        retry.dismiss();
    }

    const notices = (
        <>
            {problemBoxShown && (
                // The sidebar's dialog confirms, goes home and offers Undo; the shell's add-feed dialog starts on the feed's site,
                // offering to replace it.
                <FeedProblemBox
                    subscription={subscription}
                    status={status}
                    lastBroken={lastBroken?.status}
                    retry={retry}
                    boxRef={boxRef}
                    onClose={closeBackCard}
                    onUnsubscribe={() => sidebarStore.getState().actions.confirmUnsubscribe(subscription)}
                    onAddNewAddress={() =>
                        openAddFeed({
                            categoryId: subscription.categoryId,
                            address: isWebUrl(subscription.siteUrl) ? subscription.siteUrl : '',
                            replaces: { subscriptionId: subscription.id, title: subscription.title },
                        })}
                />
            )}
            {quietShown && <QuietNote subscriptionId={subscription.id} status={status} />}
        </>
    );

    return (
        <ListFrame
            {...props}
            menu={(menu) => <PageMenu scope={scope} {...menu} />}
            RenameField={PageRename}
            status={status}
            problemBoxShown={problemBoxShown}
            notices={notices}
        />
    );
}
