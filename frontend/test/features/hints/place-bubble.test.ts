// Where the bubble stands: below its control (right of one at the left edge), else above, else beside, and never over the
// control or what the step is about.

import { describe, expect, test } from 'bun:test';
import { covers, placeBubble, type Box } from '../../../src/features/hints/place-bubble';

const box = (left: number, top: number, width: number, height: number): Box => ({ left, top, right: left + width, bottom: top + height });

const DESKTOP = box(0, 0, 1440, 900);
const SMALL_PHONE = box(0, 0, 320, 568);

const BUBBLE = { width: 323, height: 148 };

const overlaps = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

// The placed bubble as a box, or null.
function placed(at: Parameters<typeof placeBubble>[0]) {
    const spot = placeBubble(at);

    return spot && { side: spot.side, box: box(spot.x, spot.y, at.bubble.width, at.bubble.height) };
}

describe('the side', () => {
    test('is below, with its middle under the control, 18px away', () => {
        expect(placeBubble({ target: box(700, 300, 40, 40), keepClear: [], bubble: BUBBLE, view: DESKTOP })).toEqual({ side: 'bottom', x: 720 - 323 / 2, y: 358 });
    });

    // ☰ on a phone: under it the bubble would hang off to one side.
    test('is right of a control at the left edge, where there is room', () => {
        const at = (width: number) => placed({ target: box(12, 12, 44, 44), keepClear: [], bubble: { width: 285, height: 142 }, view: box(0, 0, width, 780) });

        expect(at(390)).toMatchObject({ side: 'right', box: { left: 78, top: 12 } });
        expect(at(320)).toMatchObject({ side: 'bottom', box: { left: 12, top: 74 } });
    });

    // A row's check box: centred on it, the bubble would lie over the sidebar.
    test('one that starts with its control stands above the row it is about, not over it', () => {
        const row = box(393, 481, 1015, 60);
        const at = { target: box(406, 502, 20, 20), keepClear: [row], bubble: BUBBLE, view: DESKTOP, isAtStart: true };

        expect(placeBubble(at)).toEqual({ side: 'top', x: 384, y: 481 - 18 - 148 });
        expect(placeBubble({ ...at, target: box(43, 540, 20, 20), keepClear: [box(16, 520, 358, 84)], view: box(0, 0, 390, 844) })).toEqual({ side: 'top', x: 21, y: 520 - 18 - 148 });
    });

    test('is above where there is no room below', () => {
        expect(placeBubble({ target: box(700, 800, 40, 40), keepClear: [], bubble: BUBBLE, view: DESKTOP })).toEqual({ side: 'top', x: 720 - 323 / 2, y: 800 - 18 - 148 });
    });

    test('is above where it would cover the headline below', () => {
        const spot = placed({ target: box(16, 350, 97, 24), keepClear: [box(16, 380, 300, 50)], bubble: BUBBLE, view: box(0, 64, 390, 844) });

        expect(spot).toMatchObject({ side: 'top', box: { left: 12, bottom: 332 } });
    });

    test('is beside where neither fits: right, else left', () => {
        const view = box(0, 0, 1440, 300);

        expect(placeBubble({ target: box(200, 130, 40, 40), keepClear: [], bubble: BUBBLE, view })).toEqual({ side: 'right', x: 262, y: 170 + 8 - 148 });
        expect(placeBubble({ target: box(1300, 130, 40, 40), keepClear: [], bubble: BUBBLE, view })).toEqual({ side: 'left', x: 1300 - 22 - 323, y: 76 });
    });

    test('is past what the step is about when it leaves no room right beside the control', () => {
        const spot = placed({
            target: box(16, 90, 97, 24),
            keepClear: [box(16, 120, 288, 80)],
            bubble: { width: 285, height: 148 },
            view: box(0, 64, 320, 568),
        });

        expect(spot).toMatchObject({ side: 'bottom', box: { top: 218 } });
    });

    // The first step on a phone, measured: a story's row starts 19px over its dot.
    const inRow = (rowTop: number) => placed({
        target: box(21, 330, 63, 20),
        keepClear: [box(17, rowTop, 356, 455 - rowTop)],
        bubble: { width: 285, height: 142 },
        view: box(0, 64, 390, 780),
    });

    test('is above the first story’s dot, as touching the edge of its row covers nothing', () => {
        expect(inRow(311)).toMatchObject({ side: 'top', box: { bottom: 330 - 18 } });
    });

    test('is past the row on its nearer side when that is in the way', () => {
        expect(inRow(305)).toMatchObject({ side: 'top', box: { bottom: 305 - 18 } });
    });

    test('is the far edge of the screen as a last resort, still over neither', () => {
        const target = box(16, 90, 97, 24);
        const headline = box(16, 120, 288, 120);
        const spot = placed({ target, keepClear: [headline], bubble: { width: 296, height: 310 }, view: SMALL_PHONE });

        expect(spot).toMatchObject({ side: 'bottom', box: { bottom: 556 } });
        expect(overlaps(spot!.box, headline)).toBe(false);
    });

    test('is the top edge for a control in the lower half', () => {
        const spot = placed({ target: box(16, 480, 97, 24), keepClear: [box(16, 340, 288, 130)], bubble: { width: 296, height: 315 }, view: SMALL_PHONE });

        expect(spot).toMatchObject({ side: 'top', box: { top: 12 } });
    });
});

// Aa at the end of an article's row, as measured at 1440px: the trail starts the row, and the title is close under it.
describe('left of its control', () => {
    const trail = box(410, 80, 230, 24);
    const title = box(540, 160, 420, 110);
    const at = {
        target: box(1163, 72, 40, 40),
        keepClear: [],
        bubble: { width: 317, height: 147 },
        view: { left: 0, top: 64, right: 1440, bottom: 900 },
        leftClearOf: [trail, title],
    };

    test('stands level with it, over the header, and only as far up as the title asks for', () => {
        expect(placeBubble(at)).toEqual({ side: 'left', x: 1163 - 22 - 317, y: 160 - 147 });
        expect(placeBubble({ ...at, leftClearOf: [trail, box(540, 200, 420, 110)] })).toEqual({ side: 'left', x: 824, y: 92 - 147 / 2 });
        // The window's edge leaves no more: it may touch the title's box, whose letters start lower.
        expect(placeBubble({ ...at, bubble: { width: 317, height: 151 } })).toEqual({ side: 'left', x: 824, y: 12 });
    });

    test('is under it as ever where the trail or the title would be covered, or a phone has no room', () => {
        expect(placeBubble({ ...at, leftClearOf: [box(410, 80, 600, 24), title] })?.side).toBe('bottom');
        expect(placeBubble({ ...at, leftClearOf: [trail, box(540, 130, 420, 110)] })?.side).toBe('bottom');
        expect(placeBubble({ ...at, target: box(290, 72, 44, 44), view: box(0, 64, 390, 780), leftClearOf: [box(16, 130, 340, 110)] })?.side).toBe('bottom');
    });

    test('leaves what the keyboard is on alone', () => {
        expect(placeBubble({ ...at, focused: box(900, 70, 100, 40) })?.side).toBe('bottom');
    });
});

describe('what the keyboard is on', () => {
    const at = { target: box(700, 300, 40, 40), keepClear: [], bubble: BUBBLE, view: DESKTOP };

    test('is never covered while there is another place', () => {
        const below = box(720, 380, 120, 44);
        const spot = placed({ ...at, focused: below });

        expect(spot).toMatchObject({ side: 'top' });
        expect(overlaps(spot!.box, below)).toBe(false);
    });

    test('goes before what the step is about', () => {
        const headline = box(600, 200, 300, 60);
        const below = box(720, 380, 120, 44);
        const view = box(0, 0, 1000, 600);

        // Left alone it would stand below, as the headline is above.
        expect(placed({ ...at, view, keepClear: [headline] })).toMatchObject({ side: 'bottom' });
        expect(overlaps(placed({ ...at, view, keepClear: [headline], focused: below })!.box, below)).toBe(false);
    });

    test('is what the caller is told of when every place would cover it', () => {
        const spot = placeBubble({ target: box(16, 90, 97, 24), keepClear: [], focused: box(16, 200, 288, 300), bubble: BUBBLE, view: SMALL_PHONE })!;

        expect(covers(spot, BUBBLE, box(16, 200, 288, 300))).toBe(true);
    });
});

describe('the screen', () => {
    test('holds it whole, 12px from the edge, at both ends of a row', () => {
        const bubble = { width: 285, height: 143 };

        expect(placeBubble({ target: box(0, 10, 44, 44), keepClear: [], bubble, view: SMALL_PHONE })?.x).toBe(12);
        expect(placeBubble({ target: box(276, 10, 44, 44), keepClear: [], bubble, view: SMALL_PHONE })?.x).toBe(320 - 12 - 285);
    });

    test('ends at the header: what is under the header is no room', () => {
        const target = box(16, 210, 97, 24);
        const at = { target, keepClear: [box(16, 240, 300, 50)], bubble: { width: 285, height: 143 } };

        expect(placeBubble({ ...at, view: box(0, 0, 390, 844) })?.side).toBe('top');
        expect(placeBubble({ ...at, view: { left: 0, top: 64, right: 390, bottom: 844 } })?.side).toBe('bottom');
    });

    // Every place of the first step's dot on a small phone, with the bubble as tall as the text sizes make it.
    test('keeps it whole on the screen and off the control, wherever that is at 320px', () => {
        let shown = 0;
        let clear = 0;

        for (const height of [143, 220, 310, 400, 520]) {
            for (let top = -40; top < 600; top += 7) {
                const target = box(16, top, 97, 24);
                const headline = box(16, top + 30, 288, 90);
                const spot = placed({ target, keepClear: [headline], bubble: { width: 296, height }, view: SMALL_PHONE });

                if (!spot)
                    continue;

                shown += 1;

                // Taller ones can leave no room on either side of the control.
                if (height <= 220)
                    expect(overlaps(spot.box, target)).toBe(false);

                clear += overlaps(spot.box, headline) ? 0 : 1;
                expect(spot.box.left).toBeGreaterThanOrEqual(12);
                expect(spot.box.right).toBeLessThanOrEqual(308);
                expect(spot.box.top).toBeGreaterThanOrEqual(12);
                expect(spot.box.bottom).toBeLessThanOrEqual(556);
            }
        }

        expect(shown).toBeGreaterThan(100);
        expect(clear).toBeGreaterThan(100);
    });
});

describe('nowhere', () => {
    test('while the control is out of sight, on any side', () => {
        for (const target of [box(700, -60, 40, 40), box(700, 910, 40, 40), box(-60, 300, 40, 40), box(1450, 300, 40, 40)])
            expect(placeBubble({ target, keepClear: [], bubble: BUBBLE, view: DESKTOP })).toBeNull();
    });

    test('once the header covers the middle of the control', () => {
        const at = { keepClear: [], bubble: BUBBLE, view: { left: 0, top: 64, right: 1440, bottom: 900 } };

        expect(placeBubble({ ...at, target: box(700, 46, 40, 40) })).not.toBeNull();
        expect(placeBubble({ ...at, target: box(700, 42, 40, 40) })).toBeNull();
    });
});

describe('without room', () => {
    test('covers what the step is about before the control', () => {
        const target = box(16, 250, 97, 24);
        const spot = placed({ target, keepClear: [box(16, 280, 288, 50)], bubble: { width: 296, height: 240 }, view: SMALL_PHONE });

        expect(spot).toMatchObject({ side: 'bottom', box: { top: 292 } });
        expect(overlaps(spot!.box, target)).toBe(false);
    });

    test('stands at the far edge with its foot on the screen, even when it is taller than the screen', () => {
        const at = { keepClear: [], bubble: { width: 296, height: 600 }, view: { left: 0, top: 64, right: 320, bottom: 568 } };

        for (const top of [90, 480])
            expect(placed({ ...at, target: box(16, top, 97, 24) })?.box.bottom).toBe(556);
    });
});
