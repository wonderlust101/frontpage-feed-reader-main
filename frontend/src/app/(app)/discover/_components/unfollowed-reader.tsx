'use client';

// An article opened from Discover: the app's reading page, for a feed the reader may not follow. What it reads is the public
// catalogue's, in a cache of its own, so the reader's lists never meet it.

import type { GuestFeedSummary, ItemResponse, ItemSummary } from '@frontpage/shared';
import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { guestLists } from '@/features/guest/guest-library';
import { cachedIsRead, markCachedItems } from '@/features/items/read-sync';
import type { ItemScope } from '@/features/items/items-query';
import { createQueryClient } from '@/lib/query/client';
import { FollowButton } from '../../_components/follow-button';
import { MissingPage } from '../../_components/missing-page';
import { NewestIn } from '../../_components/newest-in';
import { ReaderLoading } from '../../_components/reader-loading';
import { ReaderPage } from '../../_components/reader-page';
import { seedReaderCache } from '../../_components/reader-session';
import { ReadingSettingsLink } from '../../_components/reading-settings-link';
import { DISCOVER_PLACES, DISCOVER_SOURCE } from '../../_lib/discover-source';
import { useFollows } from '../../_lib/follow-store';
import { LibrarySourceContext, type LibrarySource } from '../../_lib/library-source';
import { READER_SOURCE } from '../../_lib/reader-source';
import { ReadActionsContext, useReadActions, type ReadActions } from '../../_lib/shared-library';
import { FeedNote } from './feed-note';
import { MoreFrom } from './more-from';
import { WantMore } from './want-more';

interface UnfollowedReaderProps {
    feed: GuestFeedSummary;
    shortId: string;
    // As ReaderPage takes it: null when it has gone, undefined when the API couldn't say.
    response: Promise<ItemResponse | null | undefined>;
    // How often the feed posts; null when that isn't known.
    pace: string | null;
    // The feed's newest other articles.
    more: ItemSummary[];
}

// Where there is no article (yet): the reader's own lists, with the ways on leading to Discover.
const READER_ON_DISCOVER: LibrarySource = { ...READER_SOURCE, places: DISCOVER_PLACES };

const ALL_ITEMS: ItemScope = { kind: 'all' };

// Some feed's: the server is still looking it up. Not All Items, whose rule under the byline is Lemon.
const PENDING_FEED: ItemScope = { kind: 'feed', id: '', slug: '' };

// One Follow in sight at a time: the bar's steps aside for the one at the end and keeps its place, but not from under the
// keyboard. On a phone it is a little narrower, and where large text leaves the bar no room (its width in em) it goes.
const ASIDE = 'not-has-focus-visible:invisible not-has-focus-visible:opacity-0';
const IN_BAR = 'flex transition-[opacity,visibility] duration-150 motion-reduce:transition-none @max-[17em]:hidden max-sm:[&>button]:min-w-[max(7.875em,calc(4.6em+2.875rem))] max-sm:[&>button]:px-2';

// The header (4rem) and the bar (3.25rem) cover the top.
const IN_SIGHT = { rootMargin: '-116px 0px 0px 0px' };

export function UnfollowedReader({ feed, shortId, response, pace, more }: UnfollowedReaderProps) {
    // As a guest's: a 401 from the public API says nothing about the reader's session.
    const [client] = useState(() => {
        const created = createQueryClient({ isGuest: true });

        // Next keeps this page hidden for longer than TanStack keeps a query nothing watches.
        created.setQueryDefaults([], { gcTime: Infinity });

        seedReaderCache(created, guestLists({ feeds: [feed] }, new Map()));

        return created;
    });
    const [scope] = useState<ItemScope>(() => ({ kind: 'feed', id: feed.id, slug: feed.slug }));
    const reader = useFollows((state) => state.client);
    const { data: subscription } = useQuery({
        ...READER_SOURCE.subscriptions,
        select: (list) => list.subscriptions.find((entry) => entry.feedId === feed.id),
    }, reader);
    const readActions = useReadActions();

    // Only a followed feed's articles have a mark, kept in the reader's lists; this page's own copy follows along.
    const setRead: ReadActions['setRead'] = async (items, isRead) => {
        if (!subscription)
            return false;

        const ids = items.map((item) => item.id);

        markCachedItems(client, ids, isRead);

        // As the reader has it, not as the public API does (always unread): counts move from there, in the reader's own category.
        const readers = items.map((item) => ({ ...item, isRead: cachedIsRead(reader, item.id) ?? item.isRead }));
        const isSaved = await readActions.setRead(readers.map((item) => ({ ...item, feed: { ...item.feed, categoryId: subscription.categoryId } })), isRead);

        // As the reader has them by now: an earlier mark may have been refused too.
        if (!isSaved)
            ids.forEach((id) => markCachedItems(client, [id], cachedIsRead(reader, id) ?? !isRead));

        return isSaved;
    };
    const actions: ReadActions = { ...readActions, setRead };

    // Through state, as the article mounts after its loading screen.
    const [lastFollow, setLastFollow] = useState<HTMLElement | null>(null);
    const [isLastInSight, setLastInSight] = useState(false);

    useEffect(() => {
        if (!lastFollow)
            return;

        const observer = new IntersectionObserver(([entry]) => setLastInSight(entry?.isIntersecting ?? false), IN_SIGHT);

        observer.observe(lastFollow);

        return () => observer.disconnect();
    }, [lastFollow]);

    const follow = <FollowButton feed={feed} />;

    return (
        <QueryClientProvider client={client}>
            <LibrarySourceContext value={DISCOVER_SOURCE}>
                <ReadActionsContext value={actions}>
                    <ReaderPage
                        scope={scope}
                        shortId={shortId}
                        response={response}
                        settingsLink={<ReadingSettingsLink />}
                        isFollowed={subscription !== undefined}
                        underFeed={<FeedNote feed={feed} pace={pace} />}
                        besideFeed={follow}
                        inBar={<span className={`${IN_BAR} ${isLastInSight ? ASIDE : ''}`}>{follow}</span>}
                        afterLastLine={
                            <>
                                <WantMore feed={feed} pace={pace} followRef={setLastFollow} />
                                <MoreFrom feed={feed} stories={more} form="end" />
                            </>
                        }
                        inMargin={<MoreFrom feed={feed} stories={more} form="margin" />}
                    />
                </ReadActionsContext>
            </LibrarySourceContext>
        </QueryClientProvider>
    );
}

export function DiscoverLoading({ shortId }: { shortId: string }) {
    return (
        <LibrarySourceContext value={READER_ON_DISCOVER}>
            <ReaderLoading scope={PENDING_FEED} shortId={shortId} />
        </LibrarySourceContext>
    );
}

// No such feed or article: back to Discover, or something of the reader's own to read.
export function DiscoverGone() {
    return (
        <LibrarySourceContext value={READER_ON_DISCOVER}>
            <MissingPage kind="article" isFramed>
                <LibrarySourceContext value={READER_SOURCE}>
                    <NewestIn scope={ALL_ITEMS} />
                </LibrarySourceContext>
            </MissingPage>
        </LibrarySourceContext>
    );
}
