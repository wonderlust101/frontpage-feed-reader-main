// The picked moods' stickers fly from their photos to the strip, and home again on Back. Copies do the flying, above everything and
// never in the way of a press; the real ones wait unseen and are there the moment a copy lands.

import { isMotionReduced } from '@/lib/preferences/reduced-motion';
import { tokenEasing } from '@/lib/token-easing';

interface Place {
    // The middle, on the screen.
    x: number;
    y: number;
    // Without its tilt, or a tilted sticker would seem larger than it is.
    size: number;
    tilt: number;
    color: string;
}

interface Flight {
    copy: HTMLElement;
    real: HTMLElement;
    // At home, the check that is pressed onto it once it is down.
    check: HTMLElement | null;
}

// By mood.
export type MoodPlaces = Map<string, Place>;

// How much of the way is flight; the rest is pressing down.
const PRESSED_AT = 0.78;
const CARRIED = 'cubic-bezier(0.32, 0.72, 0, 1)';
// Out, each at a moment of its own.
const OUT_DELAYS = [0, 20, 35, 60, 75, 100];
const HOME_DELAY = 12;
// Off the screen is far enough for one that scrolled away.
const PAST_EDGE = 60;

let inAir: Flight[] = [];
let landings: AbortController | null = null;

// Where a page's picked stickers are now, to call before the page turns.
export function moodPlaces(page: HTMLElement): MoodPlaces {
    landMoods();

    return new Map(stickersOn(page).map((sticker) => [sticker.dataset.flies!, placeOf(sticker)]));
}

// To call with the new page drawn, before it slides in.
export function flyMoods(from: MoodPlaces, page: HTMLElement, isOut: boolean) {
    if (isMotionReduced())
        return;

    // Everything is measured first and drawn after: in turns, a slow phone would lay the page out once for every sticker.
    const goals = stickersOn(page).flatMap((real) => {
        const start = from.get(real.dataset.flies!);

        return start ? [{ real, start, end: placeOf(real), border: getComputedStyle(real).border }] : [];
    });
    const soft = tokenEasing('out');

    goals.forEach(({ real, start, end, border }, index) => {
        const copy = real.cloneNode(true) as HTMLElement;
        const check = isOut ? null : (real.parentElement?.querySelector<HTMLElement>('.mood-tile-check') ?? null);
        const flight: Flight = { copy, real, check };
        const dx = start.x - end.x;
        const dy = Math.min(innerHeight + PAST_EDGE, Math.max(-PAST_EDGE, start.y)) - end.y;
        const takeOff = { transform: `translate(${dx}px, ${dy}px) rotate(${start.tilt - end.tilt}deg) scale(${start.size / end.size})`, easing: CARRIED };
        const duration = Math.min(480, 320 + Math.hypot(dx, dy) * 0.2) * (isOut ? 1 : 0.7);
        const delay = isOut ? (OUT_DELAYS[index] ?? 0) : index * HOME_DELAY;

        copy.classList.add('mood-sticker-flying');
        copy.removeAttribute('data-flies');
        Object.assign(copy.style, { left: `${end.x - end.size / 2}px`, top: `${end.y - end.size / 2}px`, rotate: `${end.tilt}deg`, border, background: end.color });
        copy.style.setProperty('--mark', `${end.size}px`);
        document.body.append(copy);
        hide(flight, true);
        inAir.push(flight);

        // Out: carried, a little larger, then pressed down. Home: straight and quicker, as every way back.
        const flying = copy.animate(isOut ? [takeOff, { offset: PRESSED_AT, transform: 'scale(1.14)', easing: soft }, { transform: 'none' }] : [takeOff, { transform: 'none' }], { duration, delay, fill: 'backwards' });

        // Its shadow and its color change only while it is pressed down, so the flight itself stays cheap.
        copy.animate(
            { backgroundColor: [start.color, end.color], boxShadow: [`${isOut ? '4px 4px' : '0 0'} 0 var(--color-slab)`, '0 0 0 var(--color-slab)'] },
            { duration: duration * (1 - PRESSED_AT), delay: delay + duration * PRESSED_AT, fill: 'both' },
        );

        flying.onfinish = () => {
            land(flight);
            check?.animate({ transform: ['scale(0.6)', 'none'] }, { duration: 160, easing: soft });
        };
    });

    if (inAir.length > 0)
        landWhenDisturbed();
}

// Puts down what is in the air at once: all of it, or only what belongs in `place`.
export function landMoods(place?: HTMLElement) {
    inAir.filter(({ real }) => !place || place.contains(real)).forEach(land);
}

function land(flight: Flight) {
    flight.copy.remove();
    hide(flight, false);
    inAir = inAir.filter((other) => other !== flight);

    if (inAir.length === 0)
        landings?.abort();
}

function hide({ real, check }: Flight, isHidden: boolean) {
    for (const element of [real, check])
        if (element)
            element.style.opacity = isHidden ? '0' : '';
}

// Scrolling (the browser's own too, on Back), another tab or a new width: nothing hangs in the air or comes down beside its place.
// A phone's bars change only the height.
function landWhenDisturbed() {
    landings?.abort();
    landings = new AbortController();

    const { signal } = landings;
    const width = innerWidth;
    const top = scrollY;

    for (const type of ['wheel', 'touchmove', 'pagehide', 'visibilitychange'])
        window.addEventListener(type, () => landMoods(), { signal, passive: true });

    window.addEventListener('scroll', () => scrollY !== top && landMoods(), { signal, passive: true });
    window.addEventListener('resize', () => innerWidth !== width && landMoods(), { signal });
}

function stickersOn(page: HTMLElement): HTMLElement[] {
    return [...page.querySelectorAll<HTMLElement>('[data-flies]')].filter((sticker) => sticker.offsetWidth > 0);
}

function placeOf(sticker: HTMLElement): Place {
    const box = sticker.getBoundingClientRect();
    const { scale, rotate, backgroundColor } = getComputedStyle(sticker);

    return {
        x: box.x + box.width / 2,
        y: box.y + box.height / 2,
        size: sticker.offsetWidth * (parseFloat(scale) || 1),
        tilt: parseFloat(rotate) || 0,
        color: backgroundColor,
    };
}
