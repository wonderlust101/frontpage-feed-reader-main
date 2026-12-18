// Whether to skip motion: the reader's Motion setting or the device asks. CSS can't stop element.animate() or a smooth
// scroll, so every script that moves things asks here first.

// The device's own ask, for a screen that shows what the device says (useMediaQuery).
export const DEVICE_REDUCES_MOTION = '(prefers-reduced-motion: reduce)';

export function isMotionReduced(): boolean {
    return document.documentElement.dataset.motion === 'reduce' || matchMedia(DEVICE_REDUCES_MOTION).matches;
}
