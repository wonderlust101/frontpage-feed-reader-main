'use client';

// After an article's last line: Follow, for whoever wants more from its feed, then the news that they follow it.

import type { GuestFeedSummary } from '@frontpage/shared';
import type { Ref } from 'react';
import { FeedSticker } from '@/components/ui/feed-sticker';
import { FollowButton } from '../../_components/follow-button';
import { useFollow } from '../../_hooks/use-follow';
import { FeedNote } from './feed-note';

interface WantMoreProps {
    feed: GuestFeedSummary;
    pace: string | null;
    // Around its Follow, for whoever watches whether that is on screen.
    followRef?: Ref<HTMLSpanElement>;
}

// The question and what it turns into share one spot, as tall as the longer one.
const SPOT = '[grid-area:1/1]';

export function WantMore({ feed, pace, followRef }: WantMoreProps) {
    const isFollowed = useFollow(feed).state !== 'none';

    return (
        <section aria-label={`Follow ${feed.title}`} className="mt-10 flex flex-wrap items-center gap-x-4 gap-y-3 border-y-[1.5px] border-rule py-5">
            <FeedSticker feedId={feed.id} title={feed.title} iconUrl={feed.iconUrl} size="ask" />
            <div className="min-w-0 flex-[1_1_12rem] leading-[1.3]">
                <h2 className="grid font-display text-title leading-tight font-bold wrap-break-word">
                    <span className={`${SPOT} ${isFollowed ? 'invisible' : ''}`}>Want More from {feed.title}?</span>
                    <span className={`${SPOT} ${isFollowed ? '' : 'invisible'}`}>You’re Following {feed.title}</span>
                </h2>
                <FeedNote feed={feed} pace={pace} />
            </div>
            <span ref={followRef} className="flex">
                <FollowButton feed={feed} />
            </span>
        </section>
    );
}
