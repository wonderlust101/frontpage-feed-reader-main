'use client';

// What a topic finds on Discover, in Add Feed: up to four feeds to follow right there. The places of four rows are kept
// whatever is found, so nothing moves while the reader types, nor when the feeds arrive.

import type { GuestFeedSummary } from '@frontpage/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useId, useRef, type MouseEvent } from 'react';
import { useToastDrawer } from '@/components/app-shell/shell-toast';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { useTryAgain } from '@/components/feedback/hooks/use-try-again';
import { ShortTryAgainNote, TryAgainButton } from '@/components/feedback/try-again';
import { FeedSticker } from '@/components/ui/feed-sticker';
import { Icon } from '@/components/ui/icon';
import { TextLink } from '@/components/ui/text-link';
import { findGuestCategory } from '@/features/categories/guest-categories';
import { catalogueQuery, catalogueWeekQuery } from '@/features/discover/catalogue-query';
import { matchFeeds } from '@/features/discover/match-feeds';
import { DISCOVER_PAGE, discoverCategoryHref } from '@/lib/routes';
import { paceOf } from '../_lib/pace';
import { isPlainClick } from '../_lib/plain-click';
import { FollowButton } from './follow-button';

const SHOWN = 4;

// How long after the last letter the number of feeds is read out.
export const SAY_AFTER_MS = 800;

const NOTHING_FOUND = 'We couldn’t find that on Discover. If you know the site’s address, paste it here.';

const COULDNT_LOAD = 'Discover couldn’t be loaded. A site’s address still works.';

const SPOT = '[grid-area:1/1]';

// Holds a pace's place until it is known, and a row's when there is none.
const USUAL_PACE = 'About 2 a day';

const UNSEEN_FEED: GuestFeedSummary = { id: '', title: '-', slug: '', categoryId: 'food-cooking', siteUrl: null, iconUrl: null, description: '', isFailing: false };

// Where most rows' category and pace fit on one line, the others' do too, a long category cut: every row stays as high as
// the next. Elsewhere they wrap to two.
const ONE_LINE = 'flex flex-wrap @min-[15em]:flex-nowrap @min-[19.25em]:flex-wrap @min-[25.5em]:flex-nowrap';

// `onLeave`: the reader goes on to Discover, in this tab.
export function TopicResults({ text, onLeave }: { text: string; onLeave: () => void }) {
    const ref = useRef<HTMLDivElement>(null);
    const labelId = useId();
    const setToastDialog = useToastDrawer();
    const { data: catalogue, isError, refetch } = useQuery({ ...catalogueQuery, retry: false });
    // Asked once: a row does without its pace.
    const { data: week } = useQuery({ ...catalogueWeekQuery, retry: false });
    const { announce } = useFeedbackActions();
    const retry = useTryAgain(!catalogue && isError);
    // A read being tried again is no error while it runs, but its line and button stay.
    const hasFailed = !catalogue && (isError || retry.state.isBusy);
    // Null until the feeds are here.
    const feeds = catalogue ? matchFeeds(catalogue.feeds, text, SHOWN) : null;
    const best = feeds?.[0];
    const spoken = hasFailed ? COULDNT_LOAD : feeds && spokenResults(feeds.length);

    // A Follow that fails says so in here, where Try Again is in reach and a screen reader hears it: the page is inert.
    useEffect(() => {
        setToastDialog?.(ref.current?.closest('dialog') ?? null);

        return () => setToastDialog?.(null);
    }, [setToastDialog]);

    // `text`: every letter starts the wait over.
    useEffect(() => {
        if (!spoken)
            return;

        const timer = setTimeout(() => announce(spoken), SAY_AFTER_MS);

        return () => clearTimeout(timer);
    }, [text, spoken, announce]);

    function leave(event: MouseEvent) {
        if (isPlainClick(event))
            onLeave();
    }

    // Once they are read the button goes, so the focus it had goes to the address.
    async function tryAgain() {
        const { data } = await refetch();

        if (data)
            ref.current?.closest('dialog')?.querySelector('input')?.focus();
    }

    const seeMore = (
        <TextLink standalone href={best ? discoverCategoryHref(best.categoryId) : DISCOVER_PAGE} onClick={leave} className="text-ui">
            See More on Discover
        </TextLink>
    );

    return (
        <div ref={ref} className="mt-2 grid grid-cols-[minmax(0,1fr)]">
            <div aria-hidden={!best || undefined} className={`${SPOT} ${best ? '' : 'invisible'}`}>
                <p id={labelId} className="text-meta font-semibold text-muted">
                    On Discover
                </p>
                {/* The role is spelled out: Safari drops it from a list without bullets. */}
                <ul role="list" aria-labelledby={labelId} className="@container mt-1.5 grid grid-cols-[minmax(0,1fr)] grid-rows-[repeat(4,1fr)] text-ui">
                    {feeds?.map((feed, index) => (
                        <TopicRow key={feed.id} feed={feed} place={index + 1} lastWeek={week?.feeds.find((entry) => entry.feedId === feed.id)?.unread} />
                    ))}
                    <TopicRow isUnseen feed={UNSEEN_FEED} place={1} />
                </ul>
                {seeMore}
            </div>
            {!catalogue && !hasFailed && (
                // Shows after a moment only, so a quick read never flashes it.
                <p className={`${SPOT} mt-1.5 flex items-center gap-2 self-start text-ui text-ink-2 transition-opacity delay-400 starting:opacity-0`}>
                    <Icon name="loading" className="motion-safe:animate-spin" />
                    Loading Discover…
                </p>
            )}
            {hasFailed && (
                <div className={`${SPOT} mt-1.5 flex flex-col items-start gap-3`}>
                    <p className="text-ui text-ink-2">{COULDNT_LOAD}</p>
                    <TryAgainButton variant="secondary" isBusy={retry.state.isBusy} onTryAgain={() => retry.run(tryAgain)} />
                    <ShortTryAgainNote state={retry.state} />
                </div>
            )}
            {feeds && !best && (
                <div className={SPOT}>
                    <p className="mt-1.5 text-ui text-ink-2">{NOTHING_FOUND}</p>
                    {seeMore}
                </div>
            )}
        </div>
    );
}

interface TopicRowProps {
    feed: GuestFeedSummary;
    // Its row, from 1.
    place: number;
    // How many new articles it brought in 7 days, once known.
    lastWeek?: number;
    isUnseen?: boolean;
}

// Follow goes on a line of its own, at the row's foot, where it would leave the words too little room (under about 19em).
function TopicRow({ feed, place, lastWeek, isUnseen }: TopicRowProps) {
    const category = findGuestCategory(feed.categoryId)?.name;
    const paceSeen = lastWeek === undefined ? 'invisible' : '';

    return (
        <li
            aria-hidden={isUnseen || undefined}
            className={`col-start-1 flex flex-wrap content-between items-center gap-x-3 gap-y-2 border-t border-edge py-2.5 @min-[19.25em]:content-center ${isUnseen ? 'invisible' : ''}`}
            style={{ gridRow: place }}
        >
            <FeedSticker feedId={feed.id} title={feed.title} size="row" iconUrl={feed.iconUrl} />
            <div className="min-w-0 flex-[1_1_7.5em]">
                <strong dir="auto" title={feed.title} className="block truncate text-left font-semibold">
                    {feed.title}
                </strong>
                {/* Each half has its dot's room on its left, and what stands first in a line loses it to the clip: no dot there. */}
                <span className="block overflow-x-clip text-meta text-muted">
                    <span className={`-ml-[0.9em] ${ONE_LINE}`}>
                        <span title={category} className="max-w-full min-w-0 truncate pl-[0.9em]">
                            {category}
                        </span>{' '}
                        <span className={`relative flex-none pl-[0.9em] whitespace-nowrap ${paceSeen}`}>
                            <span aria-hidden="true" className="absolute left-[0.32em]">· </span>
                            {lastWeek === undefined ? USUAL_PACE : paceOf(lastWeek, { isShort: true })}
                        </span>
                    </span>
                </span>
            </div>
            <span className="ms-auto flex-none">
                <FollowButton feed={feed} />
            </span>
        </li>
    );
}

function spokenResults(count: number): string {
    if (count === 0)
        return NOTHING_FOUND;

    return `${count} ${count === 1 ? 'feed' : 'feeds'} on Discover.`;
}
