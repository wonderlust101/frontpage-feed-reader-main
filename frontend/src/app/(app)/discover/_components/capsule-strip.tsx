'use client';

// Discover's categories below lg: capsules in a row that stays under the header and slides to the one being read.

import { useEffect, useRef } from 'react';
import { useDiscover } from '@/features/discover/discover-store';
import { isMotionReduced } from '@/lib/preferences/reduced-motion';
import type { MoodStops } from '../_lib/stops';
import { CategoryLink } from './category-link';

export function CapsuleStrip({ moods }: { moods: MoodStops[] }) {
    const stripRef = useRef<HTMLElement>(null);
    const read = useDiscover((state) => state.current[0]);
    const capsules = moods.flatMap((mood) => mood.categories.map((category) => ({ category, mood })));

    useEffect(() => {
        const strip = stripRef.current;
        const capsule = strip?.querySelector<HTMLElement>('[aria-current]');

        if (strip && capsule && strip.scrollWidth > strip.clientWidth)
            strip.scrollTo({ left: capsule.offsetLeft + capsule.offsetWidth / 2 - strip.clientWidth / 2, behavior: isMotionReduced() ? 'instant' : 'smooth' });
    }, [read]);

    return (
        <nav ref={stripRef} aria-label="Categories" className="discover-strip">
            {capsules.map(({ category, mood }, index) => (
                <CategoryLink key={category.id} category={category} mood={mood} index={index} className="discover-capsule" />
            ))}
        </nav>
    );
}
