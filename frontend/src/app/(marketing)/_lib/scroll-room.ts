// Extra height that lets a box be scrolled through while what's in it stays put (it is sticky). The box's own height is
// the only record of it. This is the one place that corrects the page's scroll: two would make it jump.

export function giveRoom(box: HTMLElement, px: number) {
    box.style.height = `${contentOf(box).offsetHeight + px}px`;
}

export function roomIn(box: HTMLElement): number {
    return box.offsetHeight - contentOf(box).offsetHeight;
}

// How much of it has been scrolled through.
export function usedRoom(box: HTMLElement): number {
    const moved = contentOf(box).getBoundingClientRect().top - box.getBoundingClientRect().top;

    return Math.min(roomIn(box), Math.max(0, moved));
}

// Takes it out and scrolls back by what was used, before the next paint, so nothing on the screen moves.
export function takeBackRoom(boxes: HTMLElement[]) {
    const top = scrollY;
    const used = boxes.reduce((sum, box) => sum + usedRoom(box), 0);

    for (const box of boxes)
        box.style.height = '';

    if (used > 0)
        scrollTo({ top: top - used, behavior: 'instant' });
}

// Back to where the content began to stay put, with the room still there.
export function rewindRoom(box: HTMLElement) {
    scrollTo({ top: scrollY - usedRoom(box), behavior: 'instant' });
}

function contentOf(box: HTMLElement): HTMLElement {
    return box.firstElementChild as HTMLElement;
}
