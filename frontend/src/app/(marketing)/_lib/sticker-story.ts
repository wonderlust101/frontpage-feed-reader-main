// The stickers' story, once a visit: pressed on in the hero's corners, they fly to the sample as someone scrolls and become
// the page, which holds still until they have. The sums are in desk-layout.ts and sticker-flight.ts.

import { DEVICE_REDUCES_MOTION, isMotionReduced } from '@/lib/preferences/reduced-motion';
import { tokenEasing } from '@/lib/token-easing';
import { layDesk, type DeskView, type PlacedPiece } from './desk-layout';
import { measureDesk, type DeskParts } from './desk-view';
import { clamp, mix, soft } from './easing';
import { dropRoom, giveRoom, REST_MS, restAfter, rewindRoom, roomIn, scrolledSoFar, takeBackRoom, usedRoom } from './scroll-room';
import { advance, poseOf, type Flight, type FlightInput } from './sticker-flight';
import { whenMovingOn, whenPagingDown } from './when-moving-on';

// How far the page can be scrolled while it holds, in screens; more is added as it is used up.
const HOLD_SCREENS = 2;
// Landed, the next bit of scrolling moves on.
const LET_GO_AFTER = 80;
// The share of the sheet in sight that makes it look empty, not still to come.
const IN_SIGHT = 0.15;
// Seconds a scroll counts as pushing on.
const PUSHING = 0.2;
// Seconds to end the flight at once, and for the stickers to come back in their corners.
const CUT_SHORT = 0.12;
const COME_BACK = 0.3;
// With less of the hero left than this, in px, there are none in its corners.
const FAR_ENOUGH = 60;

const LANDED: Flight = { progress: 1, push: 0, isDone: true };

export function startStickerStory(pin: HTMLElement): () => void {
    const parts = findParts(pin);

    if (!parts)
        return () => {};

    const { stage, pieces, paper } = parts;
    const deck = paper.closest('.landing-deck');
    const row = paper.closest('.landing-deck-row');
    const written = [...paper.children] as HTMLElement[];
    const abort = new AbortController();
    const device = matchMedia(DEVICE_REDUCES_MOTION);

    let isStill = isMotionReduced();
    let placed: (PlacedPiece | null)[] = [];
    let view: DeskView;
    let pinTop = 0;
    // Where each sticker's way down begins, once it has set off.
    let starts: (number | null)[] = [];
    let flight: Flight = { progress: 0, push: 0, isDone: false };
    // Seconds, of its own clock: now, of the last scroll, of the flight being cut short, and since the stickers came back.
    let clock = 0;
    let scrolledAt = -PUSHING;
    // Milliseconds without a scroll.
    let rested = 0;
    let cutAt: number | null = null;
    let backSince = -COME_BACK;
    let lastTop = scrolledSoFar();
    let isTouching = false;
    let isWaitedFor = false;
    let frame = 0;
    let lastFrame = 0;

    pin.dataset.hasStory = 'true';
    lay();

    // Opened further down (a reload, Back), or scrolled there before this script came: finished. A story someone can see
    // is never taken away again.
    if (isStill || scrollY > view!.sheet.top - view!.screenHeight) {
        flight = LANDED;
    } else {
        hold();
        pressOn();
    }

    draw();

    // Everything that changes a size: the window, the fonts, the reader's text size, the sheet being fitted.
    const sizes = new ResizeObserver(remeasure);

    sizes.observe(parts.hero);
    sizes.observe(paper);

    const setting = new MutationObserver(calmDown);

    setting.observe(document.documentElement, { attributeFilter: ['data-motion'] });

    const { signal } = abort;

    device.addEventListener('change', calmDown, { signal });
    window.addEventListener('scroll', wake, { signal, passive: true });
    window.addEventListener('touchstart', () => (isTouching = true), { signal, passive: true });
    window.addEventListener('touchend', () => (isTouching = false), { signal, passive: true });
    window.addEventListener('touchcancel', () => (isTouching = false), { signal, passive: true });
    window.addEventListener('beforeprint', land, { signal });
    whenMovingOn(land, signal);
    whenPagingDown(() => !flight.isDone && scrollY >= view.holdsAt - 1 && land(), signal);
    // Flipping to another sheet ends the flight, so nothing lands on the wrong page. A click on the sheet itself ends it and
    // no more: the page being made is the one that was clicked.
    deck?.addEventListener('click', (event) => cutShort() && row?.contains(event.target as Node) && event.stopPropagation(), { signal, capture: true });
    row?.addEventListener('scroll', () => void (row.scrollLeft > 12 && cutShort()), { signal, passive: true });
    wake();

    return () => {
        abort.abort();
        sizes.disconnect();
        setting.disconnect();
        cancelAnimationFrame(frame);
        // The page is on its way out: put back what it was given, and leave the scroll to whatever comes next.
        delete pin.dataset.hasStory;
        dropRoom([pin]);
        stage.style.top = '';
        written.forEach((part) => (part.style.opacity = ''));
        pieces.forEach((piece) => piece.removeAttribute('style'));
    };

    function lay() {
        const measured = measureDesk(parts!);

        view = measured.view;
        pinTop = measured.pinTop;
        placed = layDesk(measured.pieces, view);
        starts = placed.map(() => null);
        stage.style.top = `${measured.stageTop}px`;
    }

    function hold() {
        giveRoom(pin, Math.max(view.screenHeight * HOLD_SCREENS, roomIn(pin)));
    }

    // A new size: the stickers find their places again. In the middle of the flight it is over instead.
    function remeasure() {
        const { view: next } = measureDesk(parts!);

        if (isSameSize(next, view))
            return;

        if (flight.progress > 0.02 && !flight.isDone)
            land();

        lay();

        if (!flight.isDone)
            hold();

        draw();
    }

    function wake() {
        if (frame || isStill)
            return;

        lastFrame = performance.now();
        frame = requestAnimationFrame(tick);
    }

    // Runs only while something moves or is about to.
    function tick(now: number) {
        const seconds = clamp((now - lastFrame) / 1000, 0.001, 2);

        lastFrame = now;
        frame = step(seconds) ? requestAnimationFrame(tick) : 0;
    }

    function step(seconds: number): boolean {
        clock += seconds;

        const moved = scrolledSoFar() - lastTop;

        lastTop += moved;

        rested = restAfter(rested, seconds * 1000, moved !== 0);

        if (moved !== 0)
            scrolledAt = clock;

        // Someone who has jumped past it all has nothing to wait for.
        if (!flight.isDone && scrollY - view.holdsAt > roomIn(pin))
            letGo();

        // Turning back lets go at once, so the first move up already shows the hero.
        if (moved < 0 && usedRoom(pin) > 4) {
            if (flight.isDone)
                takeBackRoom([pin]);
            else
                rewindRoom(pin);
        }

        const isBusy = flight.isDone ? tidyUp() : fly(seconds, moved >= 0);

        draw();

        return isBusy;
    }

    function fly(seconds: number, isGoingDown: boolean): boolean {
        const past = scrollY - view.holdsAt;
        const room = roomIn(pin);

        if (cutAt !== null) {
            if (clock - cutAt > CUT_SHORT)
                letGo();

            return true;
        }

        if (past > room - view.screenHeight * 1.5)
            giveRoom(pin, past + view.screenHeight * HOLD_SCREENS);

        const { top, bottom } = view.sheet;

        // Once they stop there it plays to the end, also while they scroll on.
        isWaitedFor = scrollY + view.screenHeight > mix(top, bottom, IN_SIGHT) && (isWaitedFor || rested > REST_MS);

        const input: FlightInput = {
            past,
            holdsAt: view.holdsAt,
            startsWithin: view.screenHeight * (view.size === 'phone' || view.screenHeight < 500 ? 0.36 : 0.28),
            landedShare: view.size === 'phone' ? 0.56 : 0.45,
            isPushing: past > 0 && clock - scrolledAt < PUSHING,
            isWaitedFor,
        };
        const before = flight.progress;

        flight = advance(flight, input, seconds);
        setOff(seconds, isGoingDown || past >= -input.startsWithin);

        if (flight.isDone)
            letGo();

        return flight.isDone || rested <= REST_MS || Math.abs(flight.progress - before) > 1e-5;
    }

    // A sticker that has scrolled off the top comes in from just above the screen, not from far away.
    function setOff(seconds: number, isFalling: boolean) {
        const roof = scrollY - usedRoom(pin);

        for (const [index, piece] of placed.entries()) {
            if (!piece)
                continue;

            const top = starts[index];

            if (flight.progress <= piece.leavesAt)
                starts[index] = null;
            else if (top === null || top === undefined)
                starts[index] = Math.max(piece.home.y, roof - piece.height * piece.home.scale * 0.6);
            else if (!isFalling)
                starts[index] = top + (piece.home.y - top) * (1 - Math.exp(-seconds * 18));
        }
    }

    // Landed: a little more scrolling moves on, and the stickers go back to their corners while the hero is out of sight.
    function letGo() {
        const used = usedRoom(pin);

        flight = LANDED;
        cutAt = null;
        backSince = clock;

        // In sight, they are pressed back on, as they came.
        if (scrollY < view.holdsAt - FAR_ENOUGH) {
            backSince = -COME_BACK;
            pressOn();
        }

        if (used > 0 && used < roomIn(pin))
            giveRoom(pin, used + LET_GO_AFTER);
        else if (used === 0)
            takeBackRoom([pin]);
    }

    function tidyUp(): boolean {
        if (roomIn(pin) > 0 && rested > REST_MS && !isTouching)
            takeBackRoom([pin]);

        return roomIn(pin) > 0 || clock - backSince < COME_BACK || rested <= REST_MS;
    }

    // Whether there was a flight to end.
    function cutShort(): boolean {
        if (isStill || flight.isDone || cutAt !== null || flight.progress === 0)
            return false;

        cutAt = clock;
        wake();

        return true;
    }

    // At once, wherever it is, and without the page moving.
    function land() {
        flight = LANDED;
        cutAt = null;
        takeBackRoom([pin]);
        draw();
    }

    function calmDown() {
        if (isStill || !isMotionReduced())
            return;

        land();
        isStill = true;
        cancelAnimationFrame(frame);
        frame = 0;
        lay();
        draw();
    }

    function draw() {
        const cut = cutAt === null ? 1 : (1 - clamp((clock - cutAt) / CUT_SHORT)) ** 3;
        // Near the sample there are none in the corners, or they would be seen leaving with the hero.
        const atHome = isStill ? 1 : Math.min(clamp((view.holdsAt - scrollY) / FAR_ENOUGH), clamp((clock - backSince) / COME_BACK));

        const isAway = flight.isDone && atHome === 0;

        for (const [index, element] of pieces.entries()) {
            const piece = placed[index];

            // No layer of its own while there is nothing to see.
            element.style.willChange = isAway ? 'auto' : '';

            if (!piece) {
                element.style.opacity = '0';
                continue;
            }

            const pose = flight.isDone ? { ...piece.home, opacity: atHome } : poseOf(piece, flight.progress, starts[index] ?? piece.home.y);

            element.style.transform = `translate3d(${pose.x - piece.width / 2}px, ${pose.y - pinTop - piece.height / 2}px, 0) rotate(${pose.tilt}deg) scale(${pose.scale})`;
            element.style.opacity = String(pose.opacity * cut);
        }

        // The sheet is blank until the stickers have become its stories.
        const shown = flight.isDone || cutAt !== null ? '' : String(soft((flight.progress - 0.9) / 0.1));

        for (const part of written)
            part.style.opacity = shown;
    }

    // Each at a moment and with a turn of its own, as stickers arrive everywhere in Frontpage.
    function pressOn() {
        for (const element of pieces) {
            const face = element.firstElementChild;
            const delay = Math.random() * 400;
            const turn = (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 2);

            face?.animate([{ scale: 1.12 }, { scale: 1 }], { duration: 600, delay, easing: tokenEasing('press'), fill: 'backwards' });
            face?.animate([{ rotate: `${turn}deg` }, { rotate: '0deg' }], { duration: 480, delay, easing: tokenEasing('out'), fill: 'backwards' });
            face?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, delay, easing: tokenEasing('out'), fill: 'backwards' });
        }
    }
}

function findParts(pin: HTMLElement): DeskParts | null {
    const main = pin.parentElement;
    const hero = main?.querySelector<HTMLElement>('.landing-hero');
    const stage = pin.firstElementChild;
    const title = pin.querySelector<HTMLElement>('.landing-band-title');
    const paper = pin.querySelector<HTMLElement>('.landing-sheet');
    const pieces = [...pin.querySelectorAll<HTMLElement>('.landing-piece')];

    if (!main || !hero || !(stage instanceof HTMLElement) || !title || !paper || pieces.length === 0)
        return null;

    return { main, hero, pin, stage, pieces, title, paper };
}

function isSameSize(a: DeskView, b: DeskView): boolean {
    const sizesOf = (view: DeskView) => [view.width, view.heroHeight, view.em, view.holdsAt, view.sheet.top, view.sheet.bottom, view.words[0]?.top ?? 0];
    const other = sizesOf(b);

    return sizesOf(a).every((size, index) => Math.abs(size - other[index]!) < 2);
}
