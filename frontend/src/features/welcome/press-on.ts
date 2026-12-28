// The feeds' stickers pressed onto the sheet. They only grow, never fade, so nothing flashes.

import { isMotionReduced } from '@/lib/preferences/reduced-motion';
import { tokenEasing } from '@/lib/token-easing';

const PRESS_MS = 420;
// The nearest sticker first, the farthest this much later, and each a little off the beat.
const SPREAD_MS = 120;
const WOBBLE_MS = 40;

// One feed turned on.
export function pressDown(sticker: HTMLElement) {
    if (!isMotionReduced())
        sticker.animate({ scale: [1.22, 1] }, { duration: PRESS_MS, easing: tokenEasing('press') });
}

// An opened mood's stickers, from its place in the strip outward, so the sheet answers the press.
export function pressOn(panel: HTMLElement, tab: HTMLElement) {
    if (isMotionReduced())
        return;

    const stickers = [...panel.querySelectorAll<HTMLElement>('.feed-pick-face[data-on]')];
    const from = middleOf(tab);
    const distances = stickers.map((sticker) => {
        const at = middleOf(sticker);

        return Math.hypot(at.x - from.x, at.y - from.y);
    });
    const nearest = Math.min(...distances);
    const spread = Math.max(1, Math.max(...distances) - nearest);
    const easing = tokenEasing('press');

    stickers.forEach((sticker, index) => {
        const delay = ((distances[index]! - nearest) / spread) * SPREAD_MS + Math.random() * WOBBLE_MS;

        sticker.animate({ scale: [1.12, 1] }, { duration: PRESS_MS, delay, easing, fill: 'backwards' });
    });
}

function middleOf(element: HTMLElement) {
    const box = element.getBoundingClientRect();

    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
