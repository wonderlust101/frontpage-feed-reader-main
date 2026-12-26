// Extra height that lets a box be scrolled through while what's in it stays put (it is sticky). The box's own height is
// the only record of it. This is the one place that corrects the page's scroll: two would make it jump.

let corrected = 0;

// How far someone has scrolled, this file's own corrections left out: those would look like turning back.
export function scrolledSoFar(): number {
    return scrollY + corrected;
}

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
    const used = boxes.reduce((sum, box) => sum + usedRoom(box), 0);

    const top = scrollY;

    for (const box of boxes)
        box.style.height = '';

    if (used > 0)
        goTo(top - used, top);
}

// Back to where the content began to stay put, with the room still there.
export function rewindRoom(box: HTMLElement) {
    goTo(scrollY - usedRoom(box), scrollY);
}

// `from`: where the page was before its height changed, which can move it too.
function goTo(top: number, from: number) {
    scrollTo({ top, behavior: 'instant' });
    corrected += from - scrollY;
}

function contentOf(box: HTMLElement): HTMLElement {
    return box.firstElementChild as HTMLElement;
}
