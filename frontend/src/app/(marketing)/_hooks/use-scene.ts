// Which step of its scene a row's picture is on: null is the still picture (on the server, with less motion, and at the
// end), 0 waits below the screen, and each cue starts the next step. It plays once, as someone gets to the row.

import { useEffect, useRef, useState } from 'react';
import { DEVICE_REDUCES_MOTION, isMotionReduced } from '@/lib/preferences/reduced-motion';

// Milliseconds from the start; the last one is the end. Kept outside the component, so it is the same list every time.
export type Cues = readonly number[];

// Where the pictures change to a phone's (landing.css), for a scene that is another one there.
export const PHONE = '(max-width: 760px)';

// In one column the words sit over the picture, so the picture's own place counts (landing.css).
const ONE_COLUMN = '(max-width: 960px)';
// A row starts once it covers a third of the screen, whichever way it comes in.
const START_MARGIN = '-33.33% 0px';
// Only a row still below this much of the screen gets ready, so nothing changes in front of someone.
const BELOW = 0.95;

export function useScene<T extends HTMLElement>(cues: Cues) {
    const ref = useRef<T>(null);
    const [step, setStep] = useState<number | null>(null);

    useEffect(() => {
        const picture = ref.current;
        const row = picture?.closest('.landing-feature');

        if (!picture || !row || isMotionReduced() || row.getBoundingClientRect().top <= innerHeight * BELOW) {
            setStep(null);

            return;
        }

        // The part that moves, where that isn't the picture's first card.
        const moving = picture.querySelector('[data-moves]') ?? picture;
        const width = document.documentElement.clientWidth;
        // No step makes the picture shorter than it is still, so nothing under it moves.
        const { minHeight } = picture.style;

        picture.style.minHeight = `${picture.offsetHeight}px`;

        const device = matchMedia(DEVICE_REDUCES_MOTION);
        let timers: ReturnType<typeof setTimeout>[] = [];

        const observer = new IntersectionObserver(
            (entries) => {
                if (!entries.some((entry) => entry.isIntersecting))
                    return;

                observer.disconnect();
                timers = cues.map((at, index) => setTimeout(() => (index + 1 < cues.length ? setStep(index + 1) : rest()), at));
            },
            { root: document, rootMargin: START_MARGIN },
        );
        const setting = new MutationObserver(restIfReduced);

        function stop() {
            picture!.style.minHeight = minHeight;
            timers.forEach(clearTimeout);
            observer.disconnect();
            setting.disconnect();
            device.removeEventListener('change', restIfReduced);
            window.removeEventListener('resize', restIfResized);
            window.removeEventListener('beforeprint', rest);
        }

        function rest() {
            stop();
            setStep(null);
        }

        function restIfReduced() {
            if (isMotionReduced())
                rest();
        }

        // Not for a new height alone: a phone's bars slide away while someone scrolls.
        function restIfResized() {
            if (document.documentElement.clientWidth !== width)
                rest();
        }

        setStep(0);
        observer.observe(matchMedia(ONE_COLUMN).matches ? moving : row);
        setting.observe(document.documentElement, { attributeFilter: ['data-motion'] });
        device.addEventListener('change', restIfReduced);
        window.addEventListener('resize', restIfResized);
        window.addEventListener('beforeprint', rest);

        return stop;
    }, [cues]);

    return { ref, step };
}
