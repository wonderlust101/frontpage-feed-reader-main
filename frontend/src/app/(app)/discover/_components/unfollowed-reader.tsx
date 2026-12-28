'use client';

// An article opened from Discover: the app's reading page, for a feed the reader may not follow. What it reads is the public
// catalogue's, in a cache of its own, so the reader's lists never meet it.

import type { GuestFeedSummary, ItemResponse } from '@frontpage/shared';
import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { guestLists } from '@/features/guest/guest-library';
import { markCachedItems } from '@/features/items/read-sync';
import type { ItemScope } from '@/features/items/items-query';
import { createQueryClient } from '@/lib/query/client';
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

interface UnfollowedReaderProps {
    feed: GuestFeedSummary;
    shortId: string;
    // As ReaderPage takes it: null when it has gone, undefined when the API couldn't say.
    response: Promise<ItemResponse | null | undefined>;
}

// Where there is no article (yet): the reader's own lists, with the ways on leading to Discover.
const READER_ON_DISCOVER: LibrarySource = { ...READER_SOURCE, places: DISCOVER_PLACES };

const ALL_ITEMS: ItemScope = { kind: 'all' };

// Some feed's: the server is still looking it up. Not All Items, whose rule under the byline is Lemon.
const PENDING_FEED: ItemScope = { kind: 'feed', id: '', slug: '' };

export function UnfollowedReader({ feed, shortId, response }: UnfollowedReaderProps) {
    // As a guest's: a 401 from the public API says nothing about the reader's session.
    const [client] = useState(() => {
        const created = createQueryClient({ isGuest: true });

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

        // The counts move in the category the reader filed the feed in, not in the catalogue's.
        const isSaved = await readActions.setRead(items.map((item) => ({ ...item, feed: { ...item.feed, categoryId: subscription.categoryId } })), isRead);

        if (!isSaved)
            markCachedItems(client, ids, !isRead);

        return isSaved;
    };
    const actions: ReadActions = { ...readActions, setRead };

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
