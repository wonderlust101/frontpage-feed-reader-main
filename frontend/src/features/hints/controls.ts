// The controls that tours and tips point at, found on the page by their `data-tour` name.

export const OPEN_LAYERS = ':popover-open, dialog[open]';

// The first one that shows.
export function findControl(name: string): HTMLElement | null {
    return named(name).find(isShown) ?? null;
}

export function findControls(name: string): HTMLElement[] {
    return named(name).filter(isShown);
}

// The names of all that show, or null while the page is still loading: before its title is there, or with a skeleton on it.
export function controlsOnPage(): string[] | null {
    const isAnySeen = (selector: string) => Array.from(document.querySelectorAll<HTMLElement>(selector)).some(isSeen);

    if (!isAnySeen('main h1') || isAnySeen('[data-skeleton]'))
        return null;

    const names = Array.from(document.querySelectorAll<HTMLElement>('[data-tour]'), (control) => control.dataset.tour ?? '');

    return Array.from(new Set(names)).filter((name) => findControl(name));
}

// The menu, sheet or dialog that a control of that name has open: right after it, or with it in the box that carries the
// name. Any of them, as each category has a ⋯.
export function openLayerOf(name: string): Element | null {
    const named = `[data-tour="${name}"]`;
    const open = document.querySelectorAll<HTMLElement>(OPEN_LAYERS);

    return Array.from(open).find((layer) => isSeen(layer) && (layer.closest(named) ?? layer.previousElementSibling?.matches(named))) ?? null;
}

// A menu, popover or dialog other than the bubble's own and the one its control is in.
export function findOpenLayer(own: HTMLElement, control: HTMLElement | null): Element | null {
    const open = document.querySelectorAll(OPEN_LAYERS);

    return Array.from(open).find((other) => !other.contains(own) && !other.contains(control)) ?? null;
}

function named(name: string): HTMLElement[] {
    return Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`));
}

function isShown(control: HTMLElement): boolean {
    return isSeen(control) && !isForScreenReaders(control);
}

function isSeen(element: HTMLElement): boolean {
    return element.checkVisibility({ visibilityProperty: true });
}

// An article's row draws some parts twice, one of them for screen readers only: 1px, or in a box of 1px.
function isForScreenReaders(control: HTMLElement): boolean {
    return [control, control.parentElement].some((box) => box !== null && box.offsetWidth === 1);
}
