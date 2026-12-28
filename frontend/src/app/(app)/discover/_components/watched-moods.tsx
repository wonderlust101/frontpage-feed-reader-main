'use client';

// Around Discover's moods: watches which category is being read.

import { useRef, type ReactNode } from 'react';
import { useCurrentCategory } from '../_hooks/use-current-category';

export function WatchedMoods({ children }: { children: ReactNode }) {
    const moodsRef = useRef<HTMLDivElement>(null);

    useCurrentCategory(moodsRef);

    return (
        <div ref={moodsRef} className="discover-moods">
            {children}
        </div>
    );
}
