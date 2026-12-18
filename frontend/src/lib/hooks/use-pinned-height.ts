// A pinned element's height on <html> as a custom property, for the scroll padding that keeps focus clear of it: its
// height while it sticks or is fixed, 0px while it scrolls with the page.

import { useEffect, type RefObject } from 'react';

type PinnedHeight = '--section-bar-h' | '--sample-strip-h' | '--reader-bar-h' | '--tuner-sheet-h';

export function usePinnedHeight(ref: RefObject<HTMLElement | null>, property: PinnedHeight) {
    useEffect(() => {
        const element = ref.current;
        const root = document.documentElement;

        if (!element)
            return;

        const measure = () => {
            const { position } = getComputedStyle(element);
            const isPinned = position === 'sticky' || position === 'fixed';

            root.style.setProperty(property, isPinned ? `${element.offsetHeight}px` : '0px');
        };

        // A media query can let go of the pin without changing the element's size, so a resize measures too.
        const observer = new ResizeObserver(measure);

        measure();
        observer.observe(element);
        window.addEventListener('resize', measure, { passive: true });

        return () => {
            observer.disconnect();
            window.removeEventListener('resize', measure);
            root.style.removeProperty(property);
        };
    }, [ref, property]);
}
