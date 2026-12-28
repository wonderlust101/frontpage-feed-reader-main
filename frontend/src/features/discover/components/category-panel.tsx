'use client';

// A category on Discover: its name, its first feeds, and the rest behind one button, which opens them in place. How many show
// at first is up to the room (discover.css); where all of them do, their number takes the button's place.

import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { useDiscover } from '../discover-store';

// `cover`: the lead's words on a note over its photo. `wide`: beside it. `half`: half the page, its smaller feeds in lines.
export type PanelShape = 'cover' | 'wide' | 'half';

interface CategoryPanelProps {
    id: string;
    name: string;
    // Its mood's, for its sticker while the category is being read.
    color: string;
    feedCount: number;
    shape: PanelShape;
    // The note lies on the photo's other side.
    isFlipped?: boolean;
    sticker: ReactNode;
    // The lead and the first small feeds.
    children: ReactNode;
    more?: ReactNode;
}

export function CategoryPanel({ id, name, color, feedCount, shape, isFlipped, sticker, children, more }: CategoryPanelProps) {
    const isOpen = useDiscover((state) => state.unfolded.includes(id));
    const isCurrent = useDiscover((state) => state.current.includes(id));
    const { toggle } = useDiscover((state) => state.actions);
    const nameId = `${id}-name`;
    const moreId = `${id}-more`;
    const others = feedCount - 1;
    // How many rows a wide page's lead stands beside: three small feeds under each other, or all of them in pairs.
    const rows = { '--rows': Math.max(1, Math.min(3, others)), '--rows-in-pairs': Math.max(1, Math.ceil(others / 2)) };

    return (
        <section
            id={id}
            aria-labelledby={nameId}
            data-shape={shape}
            data-flipped={isFlipped || undefined}
            data-feeds={feedCount}
            data-open={isOpen || undefined}
            data-current={isCurrent || undefined}
            className="discover-panel"
            style={{ ...rows, '--mood': color }}
        >
            <header className="discover-panel-head">
                {sticker}
                {/* Focused by a jump. The ring goes round the words alone. */}
                <h3 id={nameId} tabIndex={-1} className="discover-panel-name">
                    <span>{name}</span>
                </h3>
                {more && (
                    <button type="button" aria-expanded={isOpen} aria-controls={moreId} onClick={() => toggle(id)} className="discover-unfold">
                        {isOpen ? 'Show Fewer' : `All ${feedCount} Feeds`}
                        <span className="sr-only"> in {name}</span>
                        <Icon name="expand" size="inline" />
                    </button>
                )}
                <span className="discover-count">{feedCount === 1 ? '1 Feed' : `${feedCount} Feeds`}</span>
            </header>
            {/* The role is spelled out: Safari drops it from a list without bullets. */}
            <ul role="list" className="discover-first">{children}</ul>
            {more && (
                <ul role="list" id={moreId} aria-label={`More ${name} feeds`} className="discover-more">
                    {more}
                </ul>
            )}
        </section>
    );
}
