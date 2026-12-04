// Focus and scrolling for the category list's rows, in the sidebar's column or the drawer: which link is a row's, a
// focused row kept in view while rows above it are still being drawn, and focus following a row to where a move put it.

import type { FocusEvent, MouseEvent, RefObject } from 'react';

export const ROW_LINK = 'a[data-row-link]';

// A row focused past a long unfolded category lands among feed rows not drawn yet (content-visibility), which draw as
// the list scrolls to it and push it out of view; for a few frames it is brought back into view (`nearest` leaves a row
// already showing, in the sidebar or the drawer, where it is).
export function keepFocusInView(event: FocusEvent<HTMLElement>) {
    if (event.target.matches(ROW_LINK))
        keepInView(event.target);
}

// A row taller than the space left between the list's sticky strips and a toast (a long name at large text) is lined
// up by its top, just under the strip, rather than by whichever edge is nearer.
export function keepInView(link: HTMLElement) {
    let frames = 0;

    function check() {
        frames += 1;

        if (document.activeElement !== link)
            return;

        const scroller = scrollerOf(link);
        const style = scroller && getComputedStyle(scroller);
        const space = scroller && style ? scroller.clientHeight - parseFloat(style.scrollPaddingTop || '0') - parseFloat(style.scrollPaddingBottom || '0') : Infinity;

        link.scrollIntoView({ block: link.offsetHeight > space ? 'start' : 'nearest' });

        if (frames < KEEP_IN_VIEW_FRAMES)
            requestAnimationFrame(check);
    }

    requestAnimationFrame(check);
}

// The nearest ancestor that scrolls: the sidebar's column, or the drawer.
export function scrollerOf(element: HTMLElement): HTMLElement | null {
    for (let node = element.parentElement; node; node = node.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(node).overflowY))
            return node;
    }

    return null;
}

const KEEP_IN_VIEW_FRAMES = 4;

// The Menu key and Shift+F10 open the row's own menu (above), so the browser's context menu stays away; a right-click
// (button 2) keeps it.
export function keepMenuKeyQuiet(event: MouseEvent<HTMLElement>) {
    if (event.button === 0 && event.target instanceof HTMLElement && event.target.closest(ROW_LINK))
        event.preventDefault();
}

// After a move the row is drawn in its new place, a frame or two later (a category's feeds, a few more); focus follows
// it there.
export function focusRow(listRef: RefObject<HTMLElement | null>, key: string, frames = 30) {
    const link = listRef.current?.querySelector<HTMLElement>(`[data-row-key="${CSS.escape(key)}"] ${ROW_LINK}`);

    if (link) {
        link.focus();
        // Focus that was already on the row (an Alt move keeps the same link) fires no focus event to scroll it.
        keepInView(link);

        return;
    }

    if (frames > 0)
        requestAnimationFrame(() => focusRow(listRef, key, frames - 1));
}
