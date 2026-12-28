// Watches the control a bubble points at for as long as the bubble is there: where it is, and whether anything is over it.

import { useEffect, useEffectEvent, type RefObject } from 'react';
import { findControls, findOpenLayer } from '../controls';

export interface Anchor {
    // A visible control with that `data-tour` name; null when there is none, or the bubble points at nothing.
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
        // Not of the bubble's own: its size says what matters there.
        const attributes = new MutationObserver((changes) => {
            if (changes.some(({ target }) => !own.contains(target)))
                look();
        });
        let moves: IntersectionObserver | undefined;
        let control: HTMLElement | null = null;
        // It has been in sight, so the bubble stays with it.
        let isMet = false;
        let over: Element | null = null;

        function look() {
            const found = target === null ? null : choose(target);
            const open = findOpenLayer(own!, found);

            // Gone from the page, both say so by their size alone.
            watchInstead(control, found);
            watchInstead(over, open);
            isMet = found !== null && ((isMet && found === control) || isInSight(found, own!));
            control = found;
            over = open;

            report({ control, sight: over ? 'aside' : target !== null && !(control && isInSight(control, own!)) ? 'away' : 'clear' });

            moves?.disconnect();
            moves = control ? watchPlace(control, look) : undefined;
        }

        // Of several with that name (Discover's Follows): the one with the focus, as the reader was brought to it, else the
        // first in sight. It stays that one until it is out of sight and the focus is on another.
        function choose(name: string): HTMLElement | null {
            const all = findControls(name);
            const same = isMet ? all.find((one) => one === control) : undefined;

            if (same && isInSight(same, own!))
                return same;

            const focused = all.find((one) => one.contains(document.activeElement) && (!same || one.closest('dialog') === same.closest('dialog')));

            return focused ?? same ?? all.find((one) => isInSight(one, own!)) ?? all[0] ?? null;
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
        // A transition: a bar that fades in hides its controls until it has started.
        for (const type of ['scroll', 'resize', 'toggle', 'focusin', 'transitionend'])
            window.addEventListener(type, look, { capture: true, passive: true, signal: listening.signal });

        // On its way to another control it is nowhere for a moment: only `focusin` counts then, or the bubble would flicker.
        window.addEventListener('focusout', (event) => {
            if (!event.relatedTarget)
                look();
        }, { capture: true, signal: listening.signal });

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
