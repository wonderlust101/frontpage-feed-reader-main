// Where the new articles button stands: on the first day's line while the day fits beside it, else at the foot of the screen
// (`data-at-foot`), as on every phone. Measured, since it depends on the text size, the sidebar, the window and the count.

import { useLayoutEffect, type RefObject } from 'react';

// Kept between a day's words and the button, in its own text size.
const GAP_EMS = 0.5;

// Tailwind's sm, as the button's phone sizes in components.css.
const PHONE = '(width < 40rem)';

export function useNewArticlesPlace(ref: RefObject<HTMLElement | null>): void {
    useLayoutEffect(() => {
        const place = ref.current;
        // The list it stands on: as wide as the button's own box on the line, and still there while that is at the foot.
        const list = place?.parentElement;
        const frame = place?.firstElementChild;
        const show = place?.querySelector('button');

        if (!list || !(frame instanceof HTMLElement) || !show)
            return;

        // The browser tells of a size before it paints it, the first one too, so it never shows in the wrong place.
        const observer = new ResizeObserver(() => {
            const { left } = list.getBoundingClientRect();
            // The widest day of all, since the button stands over each one's line in its turn.
            const words = Array.from(list.querySelectorAll('h2 span:not(:has(span))'), (part) => part.getBoundingClientRect().right - left);
            const day = Math.max(0, ...words) + GAP_EMS * parseFloat(getComputedStyle(show).fontSize);

            place.toggleAttribute('data-at-foot', window.matchMedia(PHONE).matches || list.clientWidth - frame.offsetWidth < day);
            place.style.setProperty('--day-width', `${day}px`);
            place.style.setProperty('--list-width', `${list.clientWidth}px`);
        });

        observer.observe(list);
        observer.observe(frame);

        return () => observer.disconnect();
    }, [ref]);
}
