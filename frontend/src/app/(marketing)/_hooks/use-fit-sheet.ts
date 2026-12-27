// Fits the sample's sheet to the screen (_lib/fit-sheet.ts): tries each size on the page itself, before it is painted. The
// band around it is a whole screen either way, so nothing on the page moves.

import { useEffect, type RefObject } from 'react';
import { fitSheet } from '../_lib/fit-sheet';

// Leaves the band a little air rather than filling it to the last pixel.
const FILLED = 0.985;

export function useFitSheet(deckRef: RefObject<HTMLElement | null>) {
    useEffect(() => {
        const deck = deckRef.current;
        const band = deck?.closest('section');
        const title = band?.querySelector('h2');

        if (!deck || !band || !title)
            return;

        function draw(scale: number, stories: number) {
            deck!.style.setProperty('--sheet-scale', String(scale));
            deck!.dataset.stories = String(stories);
        }

        function fit() {
            // The band's least height is one screen (100svh), so it says how tall that is.
            const screen = parseFloat(getComputedStyle(band!).minHeight);

            band!.style.minHeight = '0';

            const { scale, stories } = fitSheet(document.documentElement.clientWidth, (tryScale, tryStories) => {
                draw(tryScale, tryStories);

                return band!.offsetHeight <= screen * FILLED;
            });

            draw(scale, stories);
            band!.style.minHeight = '';
        }

        // The title outside the sheet changes with the width, the fonts and the reader's text size, and never with the fit.
        const observer = new ResizeObserver(fit);

        observer.observe(title);
        window.addEventListener('resize', fit);

        return () => {
            observer.disconnect();
            window.removeEventListener('resize', fit);
        };
    }, [deckRef]);
}
