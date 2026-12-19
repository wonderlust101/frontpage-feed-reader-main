'use client';

// A list page below the shell: its header, the offline strip, a broken feed's problem box or a quiet feed's note, then
// its articles. It holds the title's ref, which can't cross from the server page, so Back to top can focus the title.

import type { ItemListResponse, Subscription } from '@frontpage/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Suspense, use, useEffect, useId, useRef, useState } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { Capsule } from '@/components/ui/capsule';
import { ArticleListSkeleton } from '@/features/items/components/article-list-skeleton';
import { dayStripe } from '@/features/items/components/date-heading';
import type { ItemScope } from '@/features/items/items-query';
import { readUnreadOnlyCookie, unreadOnlyCookie } from '@/features/items/unread-only';
import { useOnline } from '@/lib/hooks/use-online';
import { ITEM_COUNTS_KEY } from '@/lib/query/keys';
import { isWebUrl } from '@/lib/web-url';
import { useListTitle } from '../_hooks/use-list-title';
import { usePageLayout } from '../_hooks/use-page-layout';
import { useRetryFeed } from '../_hooks/use-retry-feed';
import { feedStatus, type FeedStatus } from '../_lib/feed-status';
import { useSidebarStore } from '../_lib/sidebar-store';
import { AddFeedContext } from './add-feed';
import { ArticleList } from './article-list';
import { FeedProblemBox } from './feed-problem-box';
import { ListHeader } from './list-header';
import { OfflineStrip } from './offline-strip';
import { QuietNote } from './quiet-note';
import { useLibrarySource } from '../_lib/library-source';

interface ListPageProps {
    scope: ItemScope;
    title: string;
    color: string;
    firstPage: Promise<ItemListResponse | null>;
    // The "Unread" filter the server drew the first page with.
    unreadOnly: boolean;
}

// The brand field: the filter is Frontpage's own, not a category's.
const UNREAD_FIELD = { color: 'var(--color-field-lemon)', onColor: 'var(--color-on-field)' };

const FILTER_NOTE = 'Shows only unread articles. Remembered on this device.';

// The list's first page when the server read it under the other filter: the browser reads it. Marked settled, as React
// marks a promise it has read, so use() takes it at once rather than suspending the list.
const NO_FIRST_PAGE: Promise<null> = Object.assign(Promise.resolve(null), { status: 'fulfilled', value: null });

export function ListPage({ scope, title, color, firstPage, unreadOnly: serverUnreadOnly }: ListPageProps) {
    const source = useLibrarySource();
    const client = useQueryClient();
    const online = useOnline();
    const { announce } = useFeedbackActions();
    const titleRef = useRef<HTMLHeadingElement>(null);
    // The browser's cookie wins over a page cached before the filter last changed.
    const [unreadOnly, setUnreadOnly] = useState(() => readUnreadOnlyCookie() ?? serverUnreadOnly);
    const filterNoteId = useId();
    const boxRef = useRef<HTMLElement>(null);
    const sidebarStore = useSidebarStore();
    const openAddFeed = use(AddFeedContext);
    // The folders follow a recoloured category, and the empty state a renamed list, as the header does.
    const { title: liveTitle, color: liveColor } = useListTitle(scope, { title, color });
    // From the lists the server seeded, so its HTML is already in the page's layout, skeleton included.
    const { layout } = usePageLayout(scope);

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
    const retryShown = problemBoxShown && status?.action === 'retry';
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

    // Said as the browser goes offline, never for a page opened offline: the strip arrives already filled, so a live
    // region on it is often not read.
    useEffect(() => {
        const sayOffline = () => announce("You're offline.");

        window.addEventListener('offline', sayOffline);

        return () => window.removeEventListener('offline', sayOffline);
    }, [announce]);

    function toggleUnreadOnly() {
        document.cookie = unreadOnlyCookie(!unreadOnly);
        setUnreadOnly(!unreadOnly);
    }

    // What never loaded (a failed first page) is read again, and the counts, so the header catches up too.
    function tryAgainOffline() {
        void client.refetchQueries({
            type: 'active',
            predicate: (query) => (query.state.status === 'error' && query.state.data === undefined) || query.queryKey[0] === ITEM_COUNTS_KEY[0],
        });
    }

    return (
        <>
            <ListHeader
                scope={scope}
                title={title}
                color={color}
                titleRef={titleRef}
                status={status}
                problemBoxShown={problemBoxShown}
                lastBroken={lastBroken?.status}
                filtered={unreadOnly}
                filter={
                    // Named apart from the rows' titles, which a screen reader hears as "Unread, <title>"; the note says what it remembers.
                    <>
                        <Capsule
                            field={UNREAD_FIELD}
                            on={unreadOnly}
                            onClick={toggleUnreadOnly}
                            aria-label="Show unread only"
                            aria-describedby={filterNoteId}
                            title={FILTER_NOTE}
                            className="unread-capsule"
                        >
                            Unread
                        </Capsule>
                        <span id={filterNoteId} hidden>
                            {FILTER_NOTE}
                        </span>
                    </>
                }
            />
            {!online && <OfflineStrip onTryAgain={tryAgainOffline} />}
            {problemBoxShown && (
                // The sidebar's dialog confirms, goes home and offers Undo; the shell's add-feed dialog starts on the feed's site,
                // offering to replace it.
                <FeedProblemBox
                    subscription={subscription}
                    status={status}
                    lastBroken={lastBroken?.status}
                    retry={retry}
                    boxRef={boxRef}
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
            <Suspense fallback={<ArticleListSkeleton scope={scope.kind} layout={layout} stripe={dayStripe(scope, liveColor)} />}>
                <ArticleList
                    scope={scope}
                    layout={layout}
                    unreadOnly={unreadOnly}
                    name={liveTitle}
                    color={liveColor}
                    firstPage={unreadOnly === serverUnreadOnly ? firstPage : NO_FIRST_PAGE}
                    titleRef={titleRef}
                    onShowAll={toggleUnreadOnly}
                />
            </Suspense>
        </>
    );
}
