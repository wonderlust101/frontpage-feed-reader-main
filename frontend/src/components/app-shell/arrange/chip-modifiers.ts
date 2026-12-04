// Where the drag chip is drawn: held where the row was picked up, under the pointer for a feed, and always on screen.

import type { Modifier } from '@dnd-kit/core';
import { picked, pointer } from './drag-session';

// A feed's chip rides just under the pointer, so the category row it would land on stays in view, lit.
// Near the screen's foot, where it would run off, it rides just above instead.
const BELOW_THE_POINTER: Modifier = ({ transform, draggingNodeRect: rect }) => {
    if (!rect)
        return transform;

    // The chip as drawn may be taller than the row it was measured from (a long name, then where it would go).
    const height = document.querySelector<HTMLElement>('.drag-chip')?.offsetHeight ?? rect.height;
    const below = transform.y + CHIP_OFFSET;
    const runsOff = rect.top + below + height > window.innerHeight - SCREEN_MARGIN;
    // Flipped, its foot sits just above the pointer (the chip is set down at the box's top, so its move is measured from it).
    const above = pointer.y - CHIP_OFFSET / 3 - height - rect.top;

    return { ...transform, y: runsOff ? above : below };
};

const CHIP_OFFSET = 36;

// The chip stays on screen, where a pointer or a thumb near an edge would carry it off, so what's carried can still be
// read; its left and top edges win on a screen too small for both. It is measured where the overlay sets it down (its
// box's top and left) at the chip's own size: the box measured at the pickup may be from before the feed lists folded,
// and the chip grows a line for where the row would go.
const ON_SCREEN: Modifier = ({ transform, draggingNodeRect }) => {
    // Nothing carried (as in the server's render, which runs this too): nothing to hold on screen.
    if (!draggingNodeRect)
        return transform;

    const chip = document.querySelector<HTMLElement>('.drag-chip');
    const box = chip?.parentElement;
    const rect = chip && box?.style.top
        ? { left: parseFloat(box.style.left), top: parseFloat(box.style.top), width: chip.offsetWidth, height: chip.offsetHeight }
        : draggingNodeRect;

    if (!rect)
        return transform;

    const right = window.innerWidth - SCREEN_MARGIN - (rect.left + rect.width);
    const bottom = window.innerHeight - SCREEN_MARGIN - (rect.top + rect.height);

    return {
        ...transform,
        x: Math.max(SCREEN_MARGIN - rect.left, Math.min(transform.x, right)),
        y: Math.max(SCREEN_MARGIN - rect.top, Math.min(transform.y, bottom)),
    };
};

const SCREEN_MARGIN = 8;

const AT_THE_PICKUP: Modifier = ({ transform }) => ({ ...transform, x: transform.x + picked.reach });

// On the drag itself (see noteShift), so the chip and the drop both follow the pointer from where the row was grabbed.
const AT_THE_ROW: Modifier = ({ transform }) => ({ ...transform, y: transform.y + picked.onDrag });

export const HELD_AT_PICKUP = [AT_THE_ROW];

export const FEED_CHIP = [AT_THE_PICKUP, BELOW_THE_POINTER, ON_SCREEN];

export const ROW_CHIP = [AT_THE_PICKUP, ON_SCREEN];
