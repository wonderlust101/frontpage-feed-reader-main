'use client';

// A page that starts anew on every visit; most are given it as their template. Next keeps the pages the reader leaves, with
// their state: the lists and Settings › Subscriptions want that, the others hold what was only true of one visit.

import { useLayoutEffect, useState, type ReactNode } from 'react';

// Gone while the page is left, and built as it shows again, not before: it then reads what is true by then.
export function EachVisit({ children }: { children: ReactNode }) {
    const [isLeft, setIsLeft] = useState(false);

    // Before the browser paints, so nobody sees the page without its content.
    useLayoutEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- being shown again draws nothing by itself; on the first visit this changes nothing
        setIsLeft(false);

        return () => setIsLeft(true);
    }, []);

    return isLeft ? null : children;
}
