// Where the bubble stands beside the control it points at. Every box is in the window's own pixels, as getBoundingClientRect
// gives them.

export type Side = 'top' | 'bottom' | 'left' | 'right';

export interface Box { left: number; top: number; right: number; bottom: number }

export interface Size { width: number; height: number }

interface Moment {
    target: Box;
    // What the step is about besides its control, such as the story's headline.
    keepClear: Box[];
    bubble: Size;
    // What the reader can see: the window, without a bar that lies over its top.
    view: Box;
}

export interface Place { side: Side; x: number; y: number }

// From the control to the bubble, whose point reaches back to the ring.
const GAP = 18;

// The ring round the control, which the bubble stays off too.
const RING = 12;

const SCREEN_EDGE = 12;

// The first place that has room and covers nothing. Without one it gives up `keepClear`, then stands at the screen's edge
// farthest from the control, whatever is there. Null only while the control is out of sight.
export function placeBubble({ target, keepClear, bubble, view }: Moment): Place | null {
    const midX = (target.left + target.right) / 2;
    const midY = (target.top + target.bottom) / 2;

    if (midX < view.left || midX > view.right || midY < view.top || midY > view.bottom)
        return null;

    const room = grow(view, -SCREEN_EDGE);
    const x = clamp(midX - bubble.width / 2, room.left, room.right - bubble.width);
    const beside = (y: number) => clamp(y, room.top, room.bottom - bubble.height);
    // Too tall for the room under the header, it lies over the header: its foot, with the buttons, stays on the screen.
    const foot = room.bottom - bubble.height;
    const far: Place = midY < (room.top + room.bottom) / 2 ? { side: 'bottom', x, y: foot } : { side: 'top', x, y: Math.min(room.top, foot) };
    const places: Place[] = [
        { side: 'bottom', x, y: target.bottom + GAP },
        { side: 'top', x, y: target.top - GAP - bubble.height },
        { side: 'right', x: target.right + GAP, y: beside(target.bottom + 8 - bubble.height) },
        { side: 'left', x: target.left - GAP - bubble.width, y: beside(midY - bubble.height / 2) },
        // Past what the step is about.
        { side: 'bottom', x, y: Math.max(...keepClear.map((box) => box.bottom), target.bottom) + GAP },
        { side: 'top', x, y: Math.min(...keepClear.map((box) => box.top), target.top) - GAP - bubble.height },
        far,
    ];
    const isFree = (place: Place, taken: Box[]) => {
        const box = { left: place.x, top: place.y, right: place.x + bubble.width, bottom: place.y + bubble.height };

        return isInside(box, room) && !taken.some((other) => overlaps(box, other));
    };
    const ring = grow(target, RING);

    return places.find((place) => isFree(place, [ring, ...keepClear])) ?? places.find((place) => isFree(place, [ring])) ?? far;
}

export function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(value, max));
}

function grow({ left, top, right, bottom }: Box, by: number): Box {
    return { left: left - by, top: top - by, right: right + by, bottom: bottom + by };
}

// Half a pixel of room for error: adding a size back to an edge it was taken from isn't exact.
function isInside(inner: Box, outer: Box): boolean {
    const { left, top, right, bottom } = grow(outer, 0.5);

    return inner.left >= left && inner.top >= top && inner.right <= right && inner.bottom <= bottom;
}

function overlaps(a: Box, b: Box): boolean {
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}
