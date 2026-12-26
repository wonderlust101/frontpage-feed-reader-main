// The Account page's stickers coming off and going on. Each only plays over a page that is already right, so nothing
// waits for it and nothing is lost if it never runs.

import { isMotionReduced } from '@/lib/preferences/reduced-motion';
import { tokenEasing } from '@/lib/token-easing';

const FADE_MS = 150;

// Lifts off by its bottom-left corner (its transform-origin); the sticker itself rests unseen, so one that waits its turn is
// held in place till then. Reduced motion has no turns: all fade at once.
export function peelOff(sticker: HTMLElement, delayMs = 0): void {
    if (isMotionReduced()) {
        sticker.animate({ opacity: [1, 0] }, { duration: FADE_MS });

        return;
    }

    sticker.animate(
        [
            { transform: 'none', opacity: 1 },
            { transform: 'translate(3px, -5px) rotate(9deg) scale(1.06)', opacity: 1, offset: 0.4 },
            { transform: 'translate(16px, -26px) rotate(26deg) scale(1.02)', opacity: 0 },
        ],
        { duration: 300, delay: delayMs, easing: tokenEasing('out'), fill: 'backwards' },
    );
}

// Starts while the old one is still lifting.
export function pressOn(sticker: HTMLElement): void {
    if (isMotionReduced()) {
        sticker.animate({ opacity: [0, 1] }, { duration: FADE_MS });

        return;
    }

    sticker.animate(
        [{ transform: 'scale(1.18) rotate(-8deg)', opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'none', opacity: 1 }],
        { duration: 420, delay: 140, easing: tokenEasing('spring'), fill: 'backwards' },
    );
}
