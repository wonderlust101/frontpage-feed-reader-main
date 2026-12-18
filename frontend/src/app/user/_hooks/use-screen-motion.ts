'use client';

// A dialog's screens (the one child marked data-screen, keyed by `screen`): a new one slides in while the old one fades
// out, and the dialog's height glides to whatever it holds now, within a screen too (help opening, New category…).

import { useLayoutEffect, useRef, type RefObject } from 'react';
import { isMotionReduced } from '@/lib/preferences/reduced-motion';
import { tokenEasing } from '@/lib/token-easing';

interface Shown {
    screen: string;
    node: HTMLElement;
    height: number;
    box: { top: number; left: number; width: number };
}

const SLIDE_PX = 16;

// `forward`: the screens a reader moves on to; going to any other is going back (the slide comes from the left).
export function useScreenMotion(dialogRef: RefObject<HTMLDialogElement | null>, screen: string, forward: readonly string[]) {
    const shown = useRef<Shown | null>(null);
    const gliding = useRef<Animation | null>(null);

    // No dependencies: every render compares the dialog's height with the last one drawn.
    // shortcut: a height change with no render between (a window resize) glides at the next render; measure in a
    // ResizeObserver if that ever shows.
    useLayoutEffect(() => {
        const dialog = dialogRef.current;
        const node = dialog?.querySelector<HTMLElement>(':scope > [data-screen]');

        if (!dialog || !node)
            return;

        // The dialog opens (showModal) after this first runs: its first size is taken once it is drawn.
        if (!dialog.open) {
            shown.current = null;
            requestAnimationFrame(() => {
                if (dialog.open && !shown.current)
                    shown.current = measure(screen, node, dialog);
            });

            return;
        }

        // A glide still running is stopped to read the height the dialog wants; it carries on from where it was.
        const running = gliding.current;
        const drawnHeight = running ? dialog.offsetHeight : null;

        running?.cancel();
        gliding.current = null;

        const before = shown.current;

        shown.current = measure(screen, node, dialog);

        if (!before)
            return;

        const isReduced = isMotionReduced();

        if (before.screen !== screen) {
            const sign = forward.includes(screen) ? 1 : -1;

            node.animate(
                isReduced ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, translate: `${sign * SLIDE_PX}px 0` }, { opacity: 1, translate: '0 0' }],
                { duration: isReduced ? 150 : 220, delay: isReduced ? 0 : 40, easing: tokenEasing('out'), fill: 'backwards' },
            );

            if (!isReduced)
                leave(dialog, before, sign);
        }

        const from = drawnHeight ?? before.height;
        const to = shown.current.height;

        if (!isReduced && Math.abs(from - to) > 1)
            gliding.current = glide(dialog, from, to, gliding);
    });
}

function measure(screen: string, node: HTMLElement, dialog: HTMLDialogElement): Shown {
    return { screen, node, height: dialog.offsetHeight, box: { top: node.offsetTop, left: node.offsetLeft, width: node.offsetWidth } };
}

// React has taken the old screen out of the page but the node is whole: it goes back in, inert and unnamed, over the
// new one, fades out (drifting the other way) and is removed.
function leave(dialog: HTMLDialogElement, before: Shown, sign: number) {
    const ghost = before.node;

    ghost.inert = true;
    ghost.setAttribute('aria-hidden', 'true');
    ghost.removeAttribute('data-screen');

    for (const named of ghost.querySelectorAll('[id]'))
        named.removeAttribute('id');

    Object.assign(ghost.style, { position: 'absolute', top: `${before.box.top}px`, left: `${before.box.left}px`, width: `${before.box.width}px`, margin: '0', pointerEvents: 'none' });
    dialog.append(ghost);
    ghost.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: `${-sign * SLIDE_PX}px 0` }], { duration: 120, easing: tokenEasing('out'), fill: 'forwards' })
        .finished.then(() => ghost.remove(), () => ghost.remove());
}

// The one layout property animated (an owner-approved exception): the frame's height, clipped while it moves. A glide
// stopped for the next one leaves the clip to it.
function glide(dialog: HTMLDialogElement, from: number, to: number, gliding: RefObject<Animation | null>): Animation {
    const animation = dialog.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 220, easing: tokenEasing('out') });

    dialog.style.overflow = 'hidden';
    animation.finished
        .then(() => dialog.style.removeProperty('overflow'))
        .catch(() => {
            if (gliding.current === null)
                dialog.style.removeProperty('overflow');
        });

    return animation;
}
