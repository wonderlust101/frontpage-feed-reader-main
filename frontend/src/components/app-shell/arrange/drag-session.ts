// The one drag in progress (there is one at a time): where the pointer is, the row picked up, and the clicks and keys
// its release must not pass on.

import { ROW_LINK } from '../row-focus';

// Escape during a drag cancels only the drag (dnd-kit still hears it): the drawer, a modal dialog, would otherwise close
// as well.
export function keepEscapeForDrag(event: KeyboardEvent) {
    if (event.key === 'Escape')
        event.preventDefault();
}

// The release's click is the drag's: it neither opens the row nor reaches anything around it (the drawer closes on a
// link's click).
function preventClick(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
}

// Where the pointer or finger is on screen during a drag (one drag at a time), and the row picked up: where it was then,
// and how far folding the feed lists moved it.
export const pointer = { y: 0 };
export const picked: { key: string; x: number; top: number; onDrag: number; reach: number; href: string; released: number | null } = {
    key: '',
    x: 0,
    top: 0,
    onDrag: 0,
    reach: 0,
    href: '',
    released: null,
};

export function notePickUp(key: string, at: { x: number; y: number }) {
    pointer.y = at.y;
    Object.assign(picked, { key, x: at.x, top: shownRow(key)?.getBoundingClientRect().top ?? 0, onDrag: 0, reach: 0 });
}

// The chip is set down where the row was as dnd-kit first measured it (its box's top), which may be before or after
// the pickup moved the row (the touch tip going, the feed lists folding). The drag is held to where the row was picked
// up, so the chip stays under the pointer and the drop is found from the pointer too: aim at a row, it lands there.
// (Let go where it was picked up, it stays: see onDragEnd.)
export function noteShift(): boolean {
    const box = document.querySelector<HTMLElement>('.drag-chip')?.parentElement;

    if (!box?.style.top)
        return false;

    const chip = box.firstElementChild as HTMLElement | null;

    picked.onDrag = picked.top - parseFloat(box.style.top);
    // A short name's chip ends before where the row was grabbed: it moves right so the grab stays inside it.
    picked.reach = chip ? Math.max(0, picked.x - parseFloat(box.style.left) - (chip.offsetWidth - CHIP_GRAB_ROOM)) : 0;

    return true;
}

// How the last drag ended, for its announcement (read after onDragEnd).
export const ended = { isInPlace: false };

export function noteEnd(isInPlace: boolean): boolean {
    ended.isInPlace = isInPlace;

    return isInPlace;
}

// How far from where it was picked up a row can be let go and still count as not moved.
export const IN_PLACE_PX = 12;

export function trackPointer(event: MouseEvent | TouchEvent) {
    pointer.y = 'touches' in event ? (event.touches[0]?.clientY ?? pointer.y) : event.clientY;
}

// A row as drawn now (the panel and the drawer both draw the list; the one on screen counts).
export function shownRow(key: string): HTMLElement | undefined {
    return Array.from(document.querySelectorAll<HTMLElement>(`[data-row-key="${window.CSS.escape(key)}"]`)).find((row) => row.checkVisibility());
}

// The row is a link: the click that comes with letting go of the button would open it (dnd-kit only stops its
// propagation). A drop ends the drag with that release; Escape ends it while the button is still down, and the click
// comes whenever it is let go. So the click is blocked from the pickup until a moment after the release, whichever
// comes first; the function returned is called as the drag ends.
export function blockReleaseClick(): () => void {
    let isReleased = false;
    const release = () => {
        isReleased = true;
    };
    const unblock = () =>
        setTimeout(() => {
            document.removeEventListener('click', preventClick, { capture: true });
            document.removeEventListener('mousedown', preventClick, { capture: true });
            document.removeEventListener('pointerup', release, { capture: true });
            document.removeEventListener('pointercancel', release, { capture: true });
        }, RELEASE_CLICK_MS);

    // A touch release's tap also brings a mousedown, which would focus the row now under the finger.
    document.addEventListener('click', preventClick, { capture: true });
    document.addEventListener('mousedown', preventClick, { capture: true });
    document.addEventListener('pointerup', release, { capture: true });
    document.addEventListener('pointercancel', release, { capture: true });

    return () => {
        if (isReleased) {
            unblock();

            return;
        }

        document.addEventListener('pointerup', unblock, { capture: true, once: true });
        document.addEventListener('pointercancel', unblock, { capture: true, once: true });
    };
}

// dnd-kit says nothing of a drag let go before React has drawn its pickup (a press that slips a few px): neither its end nor
// its cancel, and what the pickup switched on would stay on, every click on the page blocked. `finish` runs just after
// each release, once dnd-kit has had its turn; the function returned stops listening.
export function onRelease(finish: () => void): () => void {
    const releases = ['mouseup', 'touchend', 'touchcancel'] as const;
    const later = () => setTimeout(finish);

    releases.forEach((type) => window.addEventListener(type, later, { capture: true }));

    return () => releases.forEach((type) => window.removeEventListener(type, later, { capture: true }));
}

// The release's click follows it within the same input; this leaves it room.
const RELEASE_CLICK_MS = 50;

// Once the drag's end is drawn, focus goes back to the row picked up, unless something else has it (a move hands it to
// the row's new place itself).
export function refocusIfLost(key: string) {
    requestAnimationFrame(() => {
        if (document.activeElement !== document.body)
            return;

        shownRow(key)?.querySelector<HTMLElement>(ROW_LINK)?.focus();
    });
}

// How far inside the chip's end the grab point is kept.
const CHIP_GRAB_ROOM = 24;
