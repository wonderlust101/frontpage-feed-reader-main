'use client';

// One category in Discover's list or its capsules: an empty, dashed spot until the reader gets there, then its sticker in its
// mood's color, for the visit. A lemon check says that they follow something in it.

import type { MoodId } from '@frontpage/shared/catalogue';
import type { MouseEvent } from 'react';
import { CategoryIcon } from '@/components/ui/catalogue-icons';
import { CheckMark } from '@/components/ui/check-mark';
import { useDiscover, useDiscoverStore } from '@/features/discover/discover-store';
import { useFollowedCount } from '../../_hooks/use-followed-count';
import { isPlainClick } from '../../_lib/plain-click';
import { jumpToCategory } from '../_lib/jump-to-category';
import type { CategoryStop } from '../_lib/stops';

interface CategoryLinkProps {
    category: CategoryStop;
    mood: { id: MoodId; color: string };
    // Its place among all of them, for the way its sticker leans.
    index: number;
    className: string;
}

// A sticker pressed on never sits quite straight, and always the same way.
const TILTS = [-6, 5, -4, 7, -5, 4, -7, 6];

export function CategoryLink({ category, mood, index, className }: CategoryLinkProps) {
    const { id, name, feedIds } = category;
    const store = useDiscoverStore();
    const isRead = useDiscover((state) => state.current[0] === id);
    const isCurrent = useDiscover((state) => state.current.includes(id));
    const isPressed = useDiscover((state) => state.pressed.includes(id));
    const isFollowing = useFollowedCount(feedIds) > 0;

    // Not the browser's own jump: Back would then go through every category visited.
    function jump(event: MouseEvent) {
        if (isPlainClick(event) && jumpToCategory(store, id))
            event.preventDefault();
    }

    return (
        <a
            href={`#${id}`}
            onClick={jump}
            aria-current={isRead ? 'true' : undefined}
            data-current={isCurrent || undefined}
            data-pressed={isPressed || undefined}
            className={className}
            style={{ '--mood': mood.color, '--tilt': `${TILTS[index % TILTS.length]}deg` }}
        >
            <span aria-hidden="true" className="discover-stop-sticker">
                <CategoryIcon id={id} mood={mood.id} />
                {isFollowing && (
                    <span className="discover-check">
                        <CheckMark />
                    </span>
                )}
            </span>
            <span className="discover-stop-name">{name}</span>
            {isFollowing && <span className="sr-only"> (Following)</span>}
        </a>
    );
}
