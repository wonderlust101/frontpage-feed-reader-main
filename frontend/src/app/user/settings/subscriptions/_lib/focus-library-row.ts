// Moves focus to a Settings row after it changes, so keyboard and screen-reader users keep their place: its box, or its
// first visible control where the box is hidden. With no such row on screen, the main region takes focus.

import { focusWhenShown } from '../../../_lib/focus-when-shown';

// The first key is waited for; the rest are fallbacks, tried on the last frame.
export function focusLibraryRow(...keys: string[]) {
    focusWhenShown(keys.map((key) => `[data-row-key="${CSS.escape(key)}"] :is(input, button, a, select)`));
}

export function categoryKey(id: string): string {
    return `category:${id}`;
}

export function feedKey(id: string): string {
    return `feed:${id}`;
}
