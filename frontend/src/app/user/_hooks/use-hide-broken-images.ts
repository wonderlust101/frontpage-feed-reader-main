'use client';

// Hides each image in a box that fails to load, even before hydration (done with no pixels); a figcaption stays, and a
// link or paragraph left with nothing to show goes too.

import { useEffect, type RefObject } from 'react';

export function useHideBrokenImages(ref: RefObject<HTMLElement | null>): void {
    useEffect(() => {
        const box = ref.current;

        if (!box)
            return;

        for (const img of box.querySelectorAll('img'))
            if (img.complete && img.naturalWidth === 0)
                hideImage(img);

        // error doesn't bubble, so the box listens in the capture phase.
        function hide(event: Event) {
            if (event.target instanceof HTMLImageElement)
                hideImage(event.target);
        }

        box.addEventListener('error', hide, true);

        return () => box.removeEventListener('error', hide, true);
    }, [ref]);
}

// A link the image was all of would be an invisible tab stop, named only "(opens in new tab)".
function hideImage(img: HTMLImageElement) {
    img.hidden = true;

    const link = img.closest('a');

    if (!link || !isEmptyNow(link))
        return;

    link.hidden = true;

    const paragraph = link.closest('p');

    if (paragraph && isEmptyNow(paragraph))
        paragraph.hidden = true;
}

// No text and no image still showing.
function isEmptyNow(element: HTMLElement) {
    return element.textContent?.trim() === '' && [...element.querySelectorAll('img')].every((img) => img.hidden);
}
