// Extra height that lets a box be scrolled through while what's in it stays put (it is sticky). The box's own height is
// the only record of it. This is the one place that corrects the page's scroll: two would make it jump.

let corrected = 0;

// Boxes with room now. While there are any, the browser's own scroll anchoring is off: on top of the corrections here it
// would move the page twice.
const roomy = new Set<HTMLElement>();

// How far someone has scrolled, this file's own corrections left out: those would look like turning back.
export function scrolledSoFar(): number {
    return scrollY + corrected;
}

// Time without scrolling, in ms, by which someone has stopped, and it is safe to take room out.
export const REST_MS = 300;

// How long that has lasted a frame later. A long gap between frames counts for little: a busy browser holds on to turns of
// the wheel, and taking room out under one of those would move the page.
export function restAfter(rested: number, sinceLastFrame: number, hasMoved: boolean): number {
    return hasMoved ? 0 : rested + Math.min(sinceLastFrame, 34);
}

export function giveRoom(box: HTMLElement, px: number) {
    roomy.add(box);
    document.documentElement.style.overflowAnchor = 'none';
    box.style.height = `${contentOf(box).offsetHeight + px}px`;
}

// None unless it was given some: a box can be taller than its content by its own padding.
export function roomIn(box: HTMLElement): number {
    return box.style.height === '' ? 0 : box.offsetHeight - contentOf(box).offsetHeight;
}

// How much of it has been scrolled through.
export function usedRoom(box: HTMLElement): number {
    const moved = contentOf(box).getBoundingClientRect().top - box.getBoundingClientRect().top;

    return Math.min(roomIn(box), Math.max(0, moved));
}

// Takes it out and scrolls back by what was used, before the next paint, so nothing on the screen moves.
export function takeBackRoom(boxes: HTMLElement[]) {
    const used = boxes.reduce((sum, box) => sum + usedRoom(box), 0);

    // The scroll first: a page too short for where it is scrolled to, even for a moment, and Firefox may go to the top.
    if (used > 0)
        goTo(scrollY - used);

    dropRoom(boxes);
}

// The same without the scroll, for a page on its way out: that belongs to the one after it.
export function dropRoom(boxes: HTMLElement[]) {
    for (const box of boxes) {
        box.style.height = '';
        roomy.delete(box);
    }

    // Once the page has been drawn without the room.
    requestAnimationFrame(() => {
        if (roomy.size === 0)
            document.documentElement.style.overflowAnchor = '';
    });
}

// Back to where the content began to stay put, with the room still there.
export function rewindRoom(box: HTMLElement) {
    goTo(scrollY - usedRoom(box));
}

function goTo(top: number) {
    const from = scrollY;

    scrollTo({ top, behavior: 'instant' });
    corrected += from - scrollY;
}

function contentOf(box: HTMLElement): HTMLElement {
    return box.firstElementChild as HTMLElement;
}
