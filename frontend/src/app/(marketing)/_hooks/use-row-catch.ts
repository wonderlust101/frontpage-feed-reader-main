// Holds each row for a moment once it fills the screen, once a visit (the rules are in _lib/row-catch.ts). Each child of
// the ref is a cell whose first child is the row, sticky in it (landing.css).

import { useEffect, useRef } from 'react';
import { DEVICE_REDUCES_MOTION, isMotionReduced } from '@/lib/preferences/reduced-motion';
import { barHeight } from '../_lib/bar-height';
import { nextMove, PUSH_PX } from '../_lib/row-catch';
import { giveRoom, roomIn, scrolledSoFar, takeBackRoom, usedRoom } from '../_lib/scroll-room';

// Where a row has a screen of its own (landing.css), with room around it.
export const FITS = '(min-width: 1024px) and (min-aspect-ratio: 1/1) and (min-height: 780px)';
// A page that stops under a finger feels broken.
export const TOUCH = '(pointer: coarse)';

// Only a row still below this much of the screen gets room, so a reload keeps the reader's place.
const BELOW = 0.95;
// Milliseconds without a scroll before room is taken out.
const REST = 250;

export function useRowCatch<T extends HTMLElement>() {
    const ref = useRef<T>(null);

    useEffect(() => {
        const cells = [...(ref.current?.children ?? [])].filter((cell) => cell instanceof HTMLElement);
        const heldSince = new Map<HTMLElement, number>();
        // Held once, or gone past: never again this visit.
        const isOver = new Set<HTMLElement>();
        const queries = [FITS, TOUCH, DEVICE_REDUCES_MOTION].map((query) => matchMedia(query));
        const setting = new MutationObserver(arm);
        const abort = new AbortController();
        let lastTop = scrolledSoFar();
        let scrolledAt = 0;
        let frame = 0;

        function arm() {
            takeBackRoom(cells);

            if (!matchMedia(FITS).matches || matchMedia(TOUCH).matches || isMotionReduced())
                return;

            for (const cell of cells) {
                const row = cell.firstElementChild;

                if (!(row instanceof HTMLElement) || isOver.has(cell) || cell.getBoundingClientRect().top <= innerHeight * BELOW)
                    continue;

                // A row taller than what the bar leaves of the screen stays with its middle in the middle of that.
                row.style.top = `${Math.min(0, (innerHeight + barHeight() - row.offsetHeight) / 2)}px`;
                giveRoom(cell, PUSH_PX);
            }
        }

        function finish(done: HTMLElement[]) {
            if (done.length === 0)
                return;

            done.forEach((cell) => isOver.add(cell));
            takeBackRoom(done);
        }

        function wake() {
            if (!frame && cells.some((cell) => roomIn(cell) > 0))
                frame = requestAnimationFrame(tick);
        }

        // Runs while the page scrolls or holds a row.
        function tick(now: number) {
            const moved = scrolledSoFar() - lastTop;
            const isGoingUp = moved < 0;

            lastTop += moved;

            if (moved !== 0)
                scrolledAt = now;

            const isResting = now - scrolledAt > REST;
            const done: HTMLElement[] = [];
            let isHolding = false;

            for (const cell of cells) {
                const room = roomIn(cell);

                if (room <= 0)
                    continue;

                const used = usedRoom(cell);
                const move = nextMove({ used, room, heldFor: now - (heldSince.get(cell) ?? now) }, isGoingUp);

                if (move === 'hold') {
                    isHolding = true;

                    if (!heldSince.has(cell))
                        heldSince.set(cell, now);
                } else if (move === 'let-go') {
                    giveRoom(cell, used);
                } else if (move === 'take-back' && (isGoingUp || isResting)) {
                    done.push(cell);
                }
            }

            finish(done);
            frame = isHolding || !isResting ? requestAnimationFrame(tick) : 0;
        }

        arm();
        setting.observe(document.documentElement, { attributeFilter: ['data-motion'] });
        queries.forEach((query) => query.addEventListener('change', arm, { signal: abort.signal }));
        window.addEventListener('scroll', wake, { signal: abort.signal, passive: true });
        window.addEventListener('resize', arm, { signal: abort.signal });
        window.addEventListener('beforeprint', () => takeBackRoom(cells), { signal: abort.signal });

        return () => {
            abort.abort();
            setting.disconnect();
            cancelAnimationFrame(frame);
            // The page is on its way out: the scroll is the next one's.
            cells.forEach((cell) => (cell.style.height = ''));
        };
    }, []);

    return ref;
}
