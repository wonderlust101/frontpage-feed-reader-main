// The small sums the stickers' story is made of.

export function clamp(value: number, least = 0, most = 1): number {
    return Math.min(most, Math.max(least, value));
}

export function mix(from: number, to: number, share: number): number {
    return from + (to - from) * share;
}

// Slow at both ends (smootherstep).
export function soft(share: number): number {
    const t = clamp(share);

    return t * t * t * (t * (t * 6 - 15) + 10);
}
