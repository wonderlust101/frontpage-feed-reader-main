// A smaller feed beside the lead: a card with its photo, or one line in a category that has only half the page.

import type { DiscoverFeed } from '@frontpage/shared';
import type { ReactNode } from 'react';
import { CardFoot, FeedName, FeedSquare, FollowPlace, StoryPhoto, StoryText, type CardProps } from './card-parts';

// The photo is 8.5rem at its widest, so the 320px copy is sharp on most screens.
const PHOTO_SIZES = '8.5rem';

// Without a photo a small card uses the room for words. `isLastOdd`: an odd one out fills its row on a wide page.
export function FeedCard({ feed, color, now, hasPhotos, isFirstScreen, isLastOdd, follow, filed }: CardProps & { isLastOdd?: boolean }) {
    const hasPhoto = hasPhotos && Boolean(feed.featured?.imageUrl);

    return (
        <li data-feed={feed.slug} className="discover-card" data-photo={hasPhoto || undefined} data-last-odd={isLastOdd || undefined}>
            {hasPhoto && <StoryPhoto feed={feed} color={color} isFirstScreen={isFirstScreen} sizes={PHOTO_SIZES} />}
            <div className="discover-note">
                <FeedName feed={feed} />
                <StoryText feed={feed} />
                <CardFoot feed={feed} now={now} follow={follow} filed={filed} />
            </div>
        </li>
    );
}

export function FeedLine({ feed, isLastOdd, follow, filed }: { feed: DiscoverFeed; isLastOdd?: boolean; follow?: ReactNode; filed?: ReactNode }) {
    return (
        <li data-feed={feed.slug} className="discover-line" data-last-odd={isLastOdd || undefined}>
            <FeedSquare feed={feed} />
            <div className="relative min-w-0 flex-1">
                <div className="discover-line-name">
                    <h4 title={feed.title}>{feed.title}</h4>
                    {filed}
                </div>
                <StoryText feed={feed} />
            </div>
            <FollowPlace>{follow}</FollowPlace>
        </li>
    );
}
