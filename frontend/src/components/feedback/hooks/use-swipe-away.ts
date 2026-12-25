// A message swiped away sideways by touch: it follows the finger, then leaves past SWIPE_AWAY_PX or slides back. Up and down
// still scroll the page (`touch-action: pan-y` on .toast), and × does the same for everyone who can't swipe.

import { useEffect, useRef, type PointerEvent } from 'react';

// Under this a touch is still a tap, so the buttons keep working.
const SWIPE_START_PX = 10;
const SWIPE_AWAY_PX = 72;
// As long as .toast fades.
const LEAVE_MS = 150;

export function useSwipeAway(onAway: () => void) {
    const touch = useRef<{ x: number; by: number; isSwiping: boolean } | null>(null);
    const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);

    // Another message may take this one's place while it leaves; that one must stay.
    useEffect(() => () => clearTimeout(leaving.current), []);

    function onPointerDown(event: PointerEvent<HTMLElement>) {
        if (event.pointerType === 'touch' && event.isPrimary)
            touch.current = { x: event.clientX, by: 0, isSwiping: false };
    }

    function onPointerMove(event: PointerEvent<HTMLElement>) {
        const current = touch.current;

        if (!current || !event.isPrimary)
            return;

        current.by = event.clientX - current.x;

        if (!current.isSwiping && Math.abs(current.by) < SWIPE_START_PX)
            return;

        const toast = event.currentTarget;

        if (!current.isSwiping) {
            current.isSwiping = true;
            // The finger may leave the toast, and lifting it off a button must not press that button.
            toast.setPointerCapture(event.pointerId);
            toast.dataset.swiping = '';
        }

        toast.style.translate = `${current.by}px 0`;
        toast.style.opacity = String(Math.max(0.2, 1 - Math.abs(current.by) / toast.offsetWidth));
    }

    function release(event: PointerEvent<HTMLElement>) {
        const current = touch.current;
        const toast = event.currentTarget;

        if (!current || !event.isPrimary)
            return;

        touch.current = null;
        delete toast.dataset.swiping;

        if (event.type === 'pointerup' && Math.abs(current.by) >= SWIPE_AWAY_PX) {
            toast.style.translate = `${current.by * 1.5}px 0`;
            toast.style.opacity = '0';
            leaving.current = setTimeout(onAway, LEAVE_MS);
        } else {
            toast.style.translate = '';
            toast.style.opacity = '';
        }
    }

    return { onPointerDown, onPointerMove, onPointerUp: release, onPointerCancel: release };
}
