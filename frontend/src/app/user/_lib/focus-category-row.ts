// Moves focus to a sidebar row after it changes, trying the next target when a row is gone. Panel and drawer both draw
// every row, so the visible link gets it; a target is an href, or a row key where an href shows twice.

import { focusWhenShown } from './focus-when-shown';

// With no target on screen (Settings has taken the sidebar over), the page's main region takes focus.
export function focusCategoryRow(...targets: string[]) {
    focusWhenShown(targets.map((target) =>
        target.startsWith('/') ? `[data-category-list] a[href="${CSS.escape(target)}"]` : `[data-category-list] [data-row-key="${CSS.escape(target)}"] a[data-row-link]`));
}
