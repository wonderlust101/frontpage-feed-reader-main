'use client';

// Follow and Following, a catalogue feed's one button wherever the feed shows. Its name says the state and the feed, so it
// has no aria-pressed: a toggle's name must stay the same.

import type { MouseEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { isMotionReduced } from '@/lib/preferences/reduced-motion';
import { tokenEasing } from '@/lib/token-easing';
import { useFollow, type FollowableFeed } from '../_hooks/use-follow';

// One size for both words, so nothing beside it moves. The second width (the word, then icon, gap and edges, which don't
// follow the reader's text size) takes over at 90% text, the height at 200%.
const ONE_SIZE = 'min-h-[1.6em] min-w-[max(8.1em,calc(4.6em+3.25rem))]';

export function FollowButton({ feed }: { feed: FollowableFeed }) {
    const { state, press } = useFollow(feed);
    const isFollowed = state !== 'none';

    function pressAndPop(event: MouseEvent<HTMLButtonElement>) {
        press();

        // Only for a change: a feed followed earlier asks its question first.
        if (state !== 'followed-before' && !isMotionReduced())
            event.currentTarget.animate({ scale: ['0.94', '1'] }, { duration: 220, easing: tokenEasing('out') });
    }

    return (
        <Button
            variant={isFollowed ? 'primary' : 'secondary'}
            size="compact"
            className={`${ONE_SIZE} flex-none justify-center whitespace-nowrap pointer-coarse:h-11`}
            onClick={pressAndPop}
        >
            <Icon name={isFollowed ? 'mark-read' : 'add-feed'} size="inline" />
            {/* One flex item, so the button's gap doesn't open between the word and the unseen name. */}
            <span>
                {isFollowed ? 'Following' : 'Follow'}
                <span className="sr-only"> {feed.title}</span>
            </span>
        </Button>
    );
}
