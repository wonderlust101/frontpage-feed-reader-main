// Holds each row for a moment once it fills the screen, once a visit (the rules are in _lib/row-catch.ts). Each child of
// the ref is a cell whose first child is the row, sticky in it (landing.css).

import { useEffect, useRef } from 'react';
import { DEVICE_REDUCES_MOTION, isMotionReduced } from '@/lib/preferences/reduced-motion';
import { barHeight } from '../_lib/bar-height';
import { nextMove, PUSH_PX } from '../_lib/row-catch';
import { scrollRestored } from '../_lib/scroll-restored';
import { dropRoom, giveRoom, REST_MS, restAfter, roomIn, scrolledSoFar, takeBackRoom, usedRoom } from '../_lib/scroll-room';
import { whenMovingOn, whenPagingDown } from '../_lib/when-moving-on';

// Where a row has a screen of its own (landing.css), with room around it.
export const FITS = '(min-width: 1024px) and (min-aspect-ratio: 1/1) and (min-height: 780px)';
// A page that stops under a finger feels broken.
export const TOUCH = '(pointer: coarse)';

// In screens from the top: a row gets its room below the first, so a reload keeps the reader's place, and above the
// second, in its turn, so the page is never much longer than it is.
const BELOW = 0.95;
const NEAR = 2;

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
        const { signal } = abort;
        let lastTop = scrolledSoFar();
        let rested = 0;
        let lastFrame = 0;
        let frame = 0;
        let canHold = false;

        function arm() {
            takeBackRoom(cells);
            canHold = matchMedia(FITS).matches && !matchMedia(TOUCH).matches && !isMotionReduced();
            giveNearOnesRoom();
        }

        function giveNearOnesRoom() {
            if (!canHold)
                return;

            for (const cell of cells) {
                const row = cell.firstElementChild;
                const top = cell.getBoundingClientRect().top / innerHeight;

                if (top > NEAR)
                    return;

                if (!(row instanceof HTMLElement) || isOver.has(cell) || roomIn(cell) > 0 || top <= BELOW)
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
            if (frame || !canHold || isOver.size === cells.length)
                return;

            rested = 0;
            lastFrame = performance.now();
            frame = requestAnimationFrame(tick);
        }

        // Runs while the page scrolls or holds a row.
        function tick(now: number) {
            const moved = scrolledSoFar() - lastTop;
            const isGoingUp = moved < 0;

            lastTop += moved;

            rested = restAfter(rested, now - lastFrame, moved !== 0);
            lastFrame = now;

            giveNearOnesRoom();

            const isResting = rested > REST_MS;
            const done: HTMLElement[] = [];
            let isHolding = false;

            for (const cell of cells) {
                const room = roomIn(cell);

                if (room <= 0)
                    continue;

                const used = usedRoom(cell);
                const move = nextMove({ used, room, heldFor: now - (heldSince.get(cell) ?? now) }, isGoingUp);

                if (move === 'wait')
                    continue;

                if (move === 'hold') {
                    isHolding = true;

                    if (!heldSince.has(cell))
                        heldSince.set(cell, now);
                } else if (isResting || (isGoingUp && move === 'take-back')) {
                    done.push(cell);
                } else if (move === 'let-go') {
                    giveRoom(cell, used);
                }
            }

            finish(done);
            // The next row may just have come up to the screen's edge: one frame later it would be too late for its room.
            giveNearOnesRoom();
            frame = isHolding || !isResting ? requestAnimationFrame(tick) : 0;
        }

        async function start() {
            await scrollRestored();

            if (signal.aborted)
                return;

            arm();
            setting.observe(document.documentElement, { attributeFilter: ['data-motion'] });
            queries.forEach((query) => query.addEventListener('change', arm, { signal }));
            window.addEventListener('scroll', wake, { signal, passive: true });
            window.addEventListener('resize', arm, { signal });
            window.addEventListener('beforeprint', () => takeBackRoom(cells), { signal });
            whenMovingOn(() => finish(cells), signal);
            whenPagingDown(() => finish(cells.filter((cell) => usedRoom(cell) > 0)), signal);
        }

        void start();

        return () => {
            abort.abort();
            setting.disconnect();
            cancelAnimationFrame(frame);
            // The page is on its way out: the scroll is the next one's.
            dropRoom(cells);
        };
    }, []);

    return ref;
}
