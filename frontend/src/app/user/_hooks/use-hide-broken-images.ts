'use client';

// Hides each image in a box that fails to load, including one that failed before hydration (done with no pixels), so
// the reader sees no broken-image icon; a figcaption beside it stays.

import { useEffect, type RefObject } from 'react';

export function useHideBrokenImages(ref: RefObject<HTMLElement | null>): void {
    useEffect(() => {
        const box = ref.current;

        if (!box)
            return;

        for (const img of box.querySelectorAll('img'))
            if (img.complete && img.naturalWidth === 0)
                img.hidden = true;

        // error doesn't bubble, so the box listens in the capture phase.
        function hide(event: Event) {
            if (event.target instanceof HTMLImageElement)
                event.target.hidden = true;
        }

        box.addEventListener('error', hide, true);

        return () => box.removeEventListener('error', hide, true);
    }, [ref]);
}
