// Whether the reader came to this page to do something: with a link to one feed, by Move Feeds Here, or to a filtered list.

import { useSearchParams } from 'next/navigation';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

const LINKED = ['feed', 'into'];

const FILTERS = ['category', 'status'];

// As they arrived: the address loses its feed right away, and a filter set on the page is no job.
export function useHasJob(): boolean {
    const params = useSearchParams();
    const isAny = (names: string[]) => names.some((name) => params.has(name));
    const isLinked = isAny(LINKED);
    const isJob = isLinked || isAny(FILTERS);
    const [hasJob, setHasJob] = useState(isJob);
    const hasShown = useRef(false);
    // Not as it first shows: the state has that, and the address may have lost its feed by now.
    const show = useEffectEvent(() => {
        if (hasShown.current)
            setHasJob(isJob);

        hasShown.current = true;
    });

    if (isLinked && !hasJob)
        setHasJob(true);

    // Again each time the page shows: Next keeps it, with its state, while the reader is elsewhere.
    useEffect(() => {
        const frame = requestAnimationFrame(show);

        return () => cancelAnimationFrame(frame);
    }, []);

    return hasJob;
}
