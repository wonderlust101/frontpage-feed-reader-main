// Where the new articles button stands: on the first day's line while the day fits beside it, else at the foot of the screen
// (`data-at-foot`), as on every phone. Measured, since it depends on the text size, the sidebar, the window and the count.

import { useLayoutEffect, type RefObject } from 'react';

// A usual day beside it ("Today Sunday, Dec 27 · 30 unread"), in the button's own text size.
const DAY_EMS = 17.2;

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
            const room = list.clientWidth - frame.offsetWidth;

            place.toggleAttribute('data-at-foot', window.matchMedia(PHONE).matches || room < DAY_EMS * parseFloat(getComputedStyle(show).fontSize));
            place.style.setProperty('--list-width', `${list.clientWidth}px`);
        });

        observer.observe(list);
        observer.observe(frame);

        return () => observer.disconnect();
    }, [ref]);
}
