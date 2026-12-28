'use client';

// Under a feed's name on Discover's reading page: how often it posts, and once it is followed, where it went. Both lines keep
// their place, one of them unseen, so a press moves nothing.

import type { GuestFeedSummary } from '@frontpage/shared';
import { useQuery } from '@tanstack/react-query';
import { fieldOrNone } from '@/features/categories/fields';
import { findGuestCategory } from '@/features/categories/guest-categories';
import { useFollow } from '../../_hooks/use-follow';
import { useFollows } from '../../_lib/follow-store';
import { READER_SOURCE } from '../../_lib/reader-source';

const SPOT = '[grid-area:1/1]';

export function FeedNote({ feed, pace }: { feed: GuestFeedSummary; pace: string | null }) {
    const { state, categoryName } = useFollow(feed);
    const reader = useFollows((store) => store.client);
    const { data: own } = useQuery({
        ...READER_SOURCE.categories,
        select: (list) => list.categories.find((category) => category.name === categoryName),
    }, reader);
    // Until the answer names it, the topic: a follow goes into the reader's category of that name.
    const topic = findGuestCategory(feed.categoryId);
    const place = categoryName === null ? { name: topic?.name, color: topic?.preset } : { name: categoryName, color: own?.color };
    const isFiled = state === 'followed-now' || categoryName !== null;

    return (
        <span data-note className="grid text-meta text-ink-2">
            <span className={`${SPOT} ${isFiled ? 'invisible' : ''}`}>{pace}</span>
            <span className={`${SPOT} flex items-center gap-1.5 ${isFiled ? '' : 'invisible'}`}>
                <span aria-hidden="true" className="field-dot fill-edge size-3 flex-none rounded-full" style={{ background: fieldOrNone(place.color).color }} />
                In {place.name}
            </span>
        </span>
    );
}
