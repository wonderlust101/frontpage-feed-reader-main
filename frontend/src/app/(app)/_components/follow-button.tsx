'use client';

// Follow and Following, a catalogue feed's one button wherever the feed shows. Its name says the state and the feed, so it
// has no aria-pressed: a toggle's name must stay the same.

import type { MouseEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { isMotionReduced } from '@/lib/preferences/reduced-motion';
import { tokenEasing } from '@/lib/token-easing';
import { useFollow, type FollowableFeed } from '../_hooks/use-follow';

// Both words share one cell and both looks the edge's width, so nothing beside it moves, whatever the reader's font and
// spacing. The height grows with the text from about 130%.
const ONE_SIZE = 'min-h-[1.6em] min-w-[8.1em] border-2!';

const WORDS = 'flex items-center gap-2 [grid-area:1/1]';

export function FollowButton({ feed }: { feed: FollowableFeed }) {
    const { state, press } = useFollow(feed);
    const isFollowed = state !== 'none';

    function pressAndPop(event: MouseEvent<HTMLButtonElement>) {
        press(event.currentTarget);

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
            <span className="grid justify-items-center">
                <span aria-hidden={!isFollowed || undefined} className={`${WORDS} ${isFollowed ? '' : 'invisible'}`}>
                    <Icon name="mark-read" size="inline" />
                    Following
                </span>
                <span aria-hidden={isFollowed || undefined} className={`${WORDS} ${isFollowed ? 'invisible' : ''}`}>
                    <Icon name="add-feed" size="inline" />
                    Follow
                </span>
            </span>
            <span className="sr-only"> {feed.title}</span>
        </Button>
    );
}
