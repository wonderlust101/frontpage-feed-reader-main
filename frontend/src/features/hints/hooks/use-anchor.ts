// Watches the control a bubble points at for as long as the bubble is there: where it is, and whether anything is over it.

import { useEffect, useEffectEvent, type RefObject } from 'react';

export interface Anchor {
    // The first visible control with that `data-tour` name; null when there is none, or the bubble points at nothing.
    control: HTMLElement | null;
    // "away": scrolled out of sight, or under a bar. "aside": a menu or a dialog is open over the page.
    sight: 'clear' | 'away' | 'aside';
}

interface AnchorOf {
    // A new id is a new step: it is told where its control is at once.
    id: string;
    target: string | null;
}

// `bubble`: it and the popover it lies in never count as something over the control.
export function useAnchor(bubble: RefObject<HTMLElement | null>, { id, target }: AnchorOf, onChange: (anchor: Anchor) => void) {
    const report = useEffectEvent(onChange);

    useEffect(() => {
        const box = bubble.current;
        const own = box?.closest<HTMLElement>('[popover]');

        if (!box || !own)
            return;

        const listening = new AbortController();
        const sizes = new ResizeObserver(look);
        const attributes = new MutationObserver(look);
        let moves: IntersectionObserver | undefined;
        let control: HTMLElement | null = null;
        let over: Element | null = null;

        function look() {
            const found = target === null ? null : findControl(target);
            const open = findOpenLayer(own!, found);

            // Gone from the page, both say so by their size alone.
            watchInstead(control, found);
            watchInstead(over, open);
            control = found;
            over = open;

            report({ control, sight: over ? 'aside' : target !== null && !(control && isInSight(control, own!)) ? 'away' : 'clear' });

            moves?.disconnect();
            moves = control ? watchPlace(control, look) : undefined;
        }

        function watchInstead(before: Element | null, now: Element | null) {
            if (before === now)
                return;

            if (before)
                sizes.unobserve(before);

            if (now)
                sizes.observe(now);
        }

        // The page grows and shrinks around the control, and the bubble with its words.
        sizes.observe(document.body);
        sizes.observe(box);
        // Older browsers open a dialog without a toggle event.
        attributes.observe(document.body, { subtree: true, childList: true, attributeFilter: ['open', 'data-tour'] });

        // Captured, as a list's own scroll and a popover's toggle don't bubble. Focus: the keyboard's ring goes round the bubble's.
        for (const type of ['scroll', 'resize', 'toggle', 'focusin', 'focusout'])
            window.addEventListener(type, look, { capture: true, passive: true, signal: listening.signal });

        // The on-screen keyboard resizes this one alone.
        window.visualViewport?.addEventListener('resize', look, { signal: listening.signal });

        look();

        return () => {
            listening.abort();
            sizes.disconnect();
            attributes.disconnect();
            moves?.disconnect();
        };
    }, [bubble, id, target]);
}

function findControl(target: string): HTMLElement | null {
    const named = document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`);

    const isSeen = (control: HTMLElement) => control.checkVisibility({ visibilityProperty: true }) && !isForScreenReaders(control);

    return Array.from(named).find(isSeen) ?? null;
}

// An article's row draws some parts twice, one of them for screen readers only: 1px, or in a box of 1px.
function isForScreenReaders(control: HTMLElement): boolean {
    return [control, control.parentElement].some((box) => box !== null && box.offsetWidth === 1);
}

// A menu, popover or dialog other than the bubble's own and the one its control is in.
function findOpenLayer(own: HTMLElement, control: HTMLElement | null): Element | null {
    const open = document.querySelectorAll(':popover-open, dialog[open]');

    return Array.from(open).find((other) => !other.contains(own) && !other.contains(control)) ?? null;
}

// Whether the control itself shows at its middle, rather than a bar or a message over it. A story's link lies over the
// whole story, so what is in the same article doesn't count.
function isInSight(control: HTMLElement, own: HTMLElement): boolean {
    const { left, top, width, height } = control.getBoundingClientRect();
    const shown = document.elementsFromPoint(left + width / 2, top + height / 2).find((element) => !own.contains(element));

    return shown !== undefined && (control.contains(shown) || shown.contains(control) || Boolean(control.closest('article')?.contains(shown)));
}

// Hears of a move that no scroll or resize tells of (the sidebar closing, a bar sliding in): an observer whose window is
// cut down to where the control is now, so it leaves that window as it moves.
function watchPlace(control: HTMLElement, onMove: () => void): IntersectionObserver {
    const { clientWidth, clientHeight } = document.documentElement;
    const { left, top, right, bottom } = control.getBoundingClientRect();
    const rootMargin = [top, clientWidth - right, clientHeight - bottom, left].map((side) => `${-Math.floor(side)}px`).join(' ');
    const observer = new IntersectionObserver(([entry]) => {
        const now = entry?.boundingClientRect;

        // It always reports once at the start, when nothing has moved.
        if (now && Math.max(Math.abs(now.left - left), Math.abs(now.top - top)) > 1)
            onMove();
    }, { rootMargin, threshold: 1 });

    observer.observe(control);

    return observer;
}
