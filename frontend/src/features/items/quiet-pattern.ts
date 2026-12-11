// The quiet pattern an article's picture box shows with no picture: the approved mock's maths, seeded by the article's id
// (it survives a rename, where the mock's title would not), so an article always draws the same shapes.

export interface Shape {
    kind: 'circle' | 'lozenge' | 'ring';
    cx: number;
    cy: number;
    // As drawn: a circle's radius, half a lozenge's length, a ring's radius.
    r: number;
    opacity: number;
    rotate: number;
}

const SHAPE_COUNT = 7;
const KINDS = ['circle', 'lozenge', 'ring'] as const;
const OPACITIES = [0.25, 0.4, 0.55];
// Park–Miller's modulus, 2³¹ − 1.
const MODULUS = 2147483647;
const TILTS = [-6, -3, 3, 6] as const;
// A ring smaller than this reads as a dot.
const MIN_RING = 10;

// Seven shapes over a width × height box, always the same for a seed. `clear`: the box's bottom-right corner from this
// point, where the sticker sits (with room around it): a ring's outline never crosses it, so it can't read as a stray
// outline drawn round the sticker.
export function quietShapes(seed: string, width: number, height: number, clear?: { x: number; y: number }): Shape[] {
    // A multiple of the modulus would draw zeros for ever.
    let state = Math.abs(hashOf(seed)) % MODULUS || 7;

    function next(): number {
        state = (state * 16807) % MODULUS;

        return state / MODULUS;
    }

    return Array.from({ length: SHAPE_COUNT }, () => {
        const cx = next() * width;
        const cy = next() * height;
        const r = 18 + next() * height * 0.35;
        const kind = KINDS[Math.floor(next() * 3)] ?? 'circle';
        const opacity = OPACITIES[Math.floor(next() * 3)] ?? 0.25;

        if (kind === 'lozenge')
            return { kind, cx, cy, r, opacity: opacity * 0.5, rotate: Math.round(next() * 80 - 40) };

        if (kind === 'ring')
            return clearOfSticker({ kind, cx, cy, r: r * 0.6, opacity: 0.7, rotate: 0 }, width, height, clear);

        return { kind, cx, cy, r, opacity, rotate: 0 };
    });
}

// A ring whose outline crosses the clear corner shrinks to stay outside it; one too close to shrink becomes a soft disc.
function clearOfSticker(ring: Shape, width: number, height: number, clear: { x: number; y: number } | undefined): Shape {
    if (!clear)
        return ring;

    const nearest = Math.hypot(ring.cx - Math.min(Math.max(ring.cx, clear.x), width), ring.cy - Math.min(Math.max(ring.cy, clear.y), height));
    const farthestX = Math.max(Math.abs(ring.cx - clear.x), Math.abs(ring.cx - width));
    const farthest = Math.hypot(farthestX, Math.max(Math.abs(ring.cy - clear.y), Math.abs(ring.cy - height)));

    if (ring.r < nearest || ring.r > farthest)
        return ring;

    if (nearest - 4 >= MIN_RING)
        return { ...ring, r: nearest - 4 };

    return { ...ring, kind: 'circle', opacity: OPACITIES[0] ?? 0.25 };
}

// The fallback sticker's lean: one of four, by article.
export function stickerTilt(id: string): (typeof TILTS)[number] {
    return TILTS[Math.abs(hashOf(id)) % TILTS.length] ?? 3;
}

// The mock's 32-bit string hash.
function hashOf(text: string): number {
    let hash = 7;

    for (const char of text)
        hash = (hash * 31 + char.charCodeAt(0)) | 0;

    return hash;
}
