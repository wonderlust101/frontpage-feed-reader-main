// A jump to a category, from the list, the capsules, Surprise Me or a link to it: it comes to the middle of the screen, is
// marked at once, and gets the focus on its name, so Tab and a screen reader go on from there.

import type { StoreApi } from 'zustand';
import type { DiscoverState } from '@/features/discover/discover-store';

// Panels whose tops are this close stand in one row.
const ROW_PX = 60;

// False when the category isn't on the page (yet).
export function jumpToCategory(store: StoreApi<DiscoverState>, id: string): boolean {
    const panel = categoryPanels().find((entry) => entry.id === id);

    if (!panel)
        return false;

    bringToMiddle(panel);
    store.getState().actions.hold(rowOf(panel), window.scrollY);
    panel.querySelector<HTMLElement>('h3')?.focus({ preventScroll: true });

    return true;
}

export function categoryPanels(): HTMLElement[] {
    return [...document.querySelectorAll<HTMLElement>('.discover-panel[id]')];
}

// The category itself first, then any beside it.
export function rowOf(panel: HTMLElement): string[] {
    const { top } = panel.getBoundingClientRect();
    const beside = categoryPanels().filter((entry) => entry !== panel && Math.abs(entry.getBoundingClientRect().top - top) < ROW_PX);

    return [panel, ...beside].map((entry) => entry.id);
}

// The scroll margins (discover.css) keep it clear of the header and the capsules. One too tall for the screen starts at its top.
export function bringToMiddle(element: HTMLElement) {
    const margin = parseFloat(getComputedStyle(element).scrollMarginTop) || 0;
    const isTooTall = element.getBoundingClientRect().height + margin > window.innerHeight;

    element.scrollIntoView({ block: isTooTall ? 'start' : 'center', behavior: 'instant' });
}
