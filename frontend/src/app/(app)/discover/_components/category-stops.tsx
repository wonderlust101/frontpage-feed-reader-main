'use client';

// Discover's list of categories, where the sidebar stands from lg: a line joins the ones the reader has really been to and
// leaves out what they skipped. On a short screen it scrolls by itself and keeps the category being read in sight.

import { useEffect, useId, useRef } from 'react';
import { useDiscover } from '@/features/discover/discover-store';
import type { MoodStops } from '../_lib/stops';
import { CategoryLink } from './category-link';

// The category being read stays at least this far from the list's edges.
const EDGE_PX = 40;

export function CategoryStops({ moods }: { moods: MoodStops[] }) {
    const listRef = useRef<HTMLElement>(null);
    const listId = useId();
    const read = useDiscover((state) => state.current[0]);
    const pressed = useDiscover((state) => state.pressed);
    const order = moods.flatMap((mood) => mood.categories.map((category) => category.id));

    useEffect(() => {
        const list = listRef.current;
        const stop = list?.querySelector('[aria-current]');

        if (!list || !stop || list.scrollHeight <= list.clientHeight + 1)
            return;

        const box = list.getBoundingClientRect();
        const at = stop.getBoundingClientRect();

        if (at.top < box.top + EDGE_PX || at.bottom > box.bottom - EDGE_PX)
            list.scrollTop += at.top + at.height / 2 - (box.top + box.height / 2);
    }, [read]);

    // Whether the way from the stop before is one the reader went.
    function isJoined(index: number): boolean {
        return [order[index - 1], order[index]].every((id) => id !== undefined && pressed.includes(id));
    }

    return (
        <nav ref={listRef} aria-label="Categories" className="discover-list">
            {moods.map((mood) => {
                const start = order.indexOf(mood.categories[0]?.id ?? '');
                const nameId = `${listId}-${mood.id}`;

                return (
                    <div key={mood.id} className="discover-list-mood">
                        <p id={nameId} className="discover-list-name" data-joined={isJoined(start) || undefined}>
                            {mood.name}
                        </p>
                        <ul aria-labelledby={nameId}>
                            {mood.categories.map((category, place) => {
                                const index = start + place;

                                return (
                                    <li key={category.id} data-joined={isJoined(index) || undefined} data-next-joined={isJoined(index + 1) || undefined}>
                                        <CategoryLink category={category} mood={mood} index={index} className="discover-stop" />
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                );
            })}
        </nav>
    );
}
