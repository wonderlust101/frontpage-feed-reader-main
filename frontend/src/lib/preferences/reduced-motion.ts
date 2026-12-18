// Whether to skip motion: the reader's Motion setting or the device asks. CSS can't stop element.animate() or a smooth
// scroll, so every script that moves things asks here first.

export function isMotionReduced(): boolean {
    return document.documentElement.dataset.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches;
}
