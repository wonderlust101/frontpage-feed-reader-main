'use client';

// "+1" on the Front Page tab's corner: the feeds followed on Discover since the front page was last open. It takes no room,
// and is for the eye alone: the Follow button has said it already.

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { isMotionReduced } from '@/lib/preferences/reduced-motion';
import { tokenEasing } from '@/lib/token-easing';
import { useFollowedCount } from '../_hooks/use-followed-count';
import { useFollows } from '../_lib/follow-store';
import { scopeFromPath } from '../_lib/page-scope';

export function FrontPageNews() {
    const isOpen = scopeFromPath(usePathname()) !== null;
    const count = useFollowedCount(useFollows((state) => state.news));
    const { seeNews } = useFollows((state) => state.actions);

    useEffect(() => {
        if (isOpen && count > 0)
            seeNews();
    }, [isOpen, count, seeNews]);

    if (isOpen || count === 0)
        return null;

    function pop(sticker: HTMLElement | null) {
        if (sticker && !isMotionReduced())
            sticker.animate({ scale: ['0.94', '1'] }, { duration: 220, easing: tokenEasing('out') });
    }

    return (
        <span
            // Every new number pops.
            key={count}
            ref={pop}
            data-news
            aria-hidden="true"
            className="front-page-news"
        >
            +{count}
        </span>
    );
}
