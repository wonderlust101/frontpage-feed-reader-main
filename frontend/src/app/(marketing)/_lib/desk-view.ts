// Measures what the stickers' layout needs from the page (desk-layout.ts), all from the top left of <main>, which is the
// page's, as if nothing were held in place.

import { DESK } from '../_data/desk';
import type { Box, DeskPiece, DeskView } from './desk-layout';
import { clamp } from './easing';

export interface DeskParts {
    main: HTMLElement;
    hero: HTMLElement;
    pin: HTMLElement;
    stage: HTMLElement;
    pieces: HTMLElement[];
    title: HTMLElement;
    // The front sheet's paper.
    paper: HTMLElement;
}

export interface MeasuredDesk {
    view: DeskView;
    pieces: DeskPiece[];
    // Where the stage stays while the page holds: at the top, or higher up when it is taller than the screen.
    stageTop: number;
    // The pin's own place, which the stickers are drawn from.
    pinTop: number;
}

const PHONE_WIDTH = 760;
const WIDE_WIDTH = 2200;

// The words the stickers keep clear of. A phone's date line runs from edge to edge, so all of it counts there.
const WORDS = '.landing-headline, .landing-hero p, .landing-buttons';

export function measureDesk(parts: DeskParts): MeasuredDesk {
    const { main, hero, pin, stage, pieces, title, paper } = parts;
    const width = main.clientWidth;
    const size = width < PHONE_WIDTH ? 'phone' : width >= WIDE_WIDTH ? 'wide' : 'desktop';
    const origin = main.getBoundingClientRect();
    const held = stage.getBoundingClientRect().top - pin.getBoundingClientRect().top;
    const fromMain = (box: DOMRect, lift = 0): Box => ({
        left: box.left - origin.left,
        right: box.right - origin.left,
        top: box.top - origin.top - lift,
        bottom: box.bottom - origin.top - lift,
    });
    const sheet = fromMain(paper.getBoundingClientRect(), held);
    const pinTop = pin.offsetTop;
    const screenHeight = document.documentElement.clientHeight;
    const stageHeight = stage.offsetHeight;
    const page = getComputedStyle(document.documentElement);
    // The bar's height is in rem (landing.css).
    const bar = parseFloat(page.getPropertyValue('--landing-bar-h')) * parseFloat(page.fontSize) || 0;
    // A stage taller than the screen (a small phone, or one on its side) holds with its sheet in the middle of it.
    const middle = (sheet.top + sheet.bottom) / 2 - pinTop;
    const stageTop = stageHeight <= screenHeight + 1 ? 0 : clamp((screenHeight + bar) / 2 - middle, screenHeight - stageHeight, 0);
    const shownWords = [...hero.querySelectorAll<HTMLElement>(WORDS)].filter((element) => getComputedStyle(element).visibility !== 'hidden');
    const dateLine = size === 'phone' ? hero.querySelector('.landing-dateline') : null;

    return {
        view: {
            size,
            width,
            heroHeight: hero.offsetHeight,
            screenHeight,
            em: parseFloat(getComputedStyle(pieces[0]!).fontSize),
            words: [...shownWords.flatMap(linesOf), ...(dateLine ? [dateLine.getBoundingClientRect()] : [])].map((line) => fromMain(line)),
            title: around(linesOf(title).map((line) => fromMain(line, held))),
            sheet,
            holdsAt: Math.max(1, pinTop - stageTop),
        },
        pieces: DESK.map((sticker, index) => {
            const { offsetWidth, offsetHeight } = pieces[index]!;

            return { kind: sticker.kind, width: offsetWidth, height: offsetHeight, spots: sticker[size] };
        }),
        stageTop,
        pinTop,
    };
}

// The boxes of an element's lines of text, and of the buttons in it.
function linesOf(element: HTMLElement): DOMRect[] {
    const range = document.createRange();

    range.selectNodeContents(element);

    return [...range.getClientRects()].filter((box) => box.width > 8 && box.height > 8);
}

function around(boxes: Box[]): Box {
    return {
        left: Math.min(...boxes.map((box) => box.left)),
        right: Math.max(...boxes.map((box) => box.right)),
        top: Math.min(...boxes.map((box) => box.top)),
        bottom: Math.max(...boxes.map((box) => box.bottom)),
    };
}
