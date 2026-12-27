// Extra room a box can be scrolled through while its content stays put, and taking it out without anything moving.

import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { giveRoom, REST_MS, restAfter, roomIn, scrolledSoFar, takeBackRoom, usedRoom } from '../../../../src/app/(marketing)/_lib/scroll-room';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';

const scrollTo = mock();

beforeEach(() => {
    scrollTo.mockReset();
    setGlobal('scrollTo', scrollTo);
    setGlobal('scrollY', 5000);
});

afterEach(restoreGlobals);

// A box at `top` on the screen, its content 800 tall and held `used` px down it.
function box(used: number, top = -used) {
    const element = document.createElement('div');
    const content = document.createElement('div');

    element.append(content);
    Object.defineProperty(content, 'offsetHeight', { value: 800 });
    Object.defineProperty(element, 'offsetHeight', { get: () => parseFloat(element.style.height) || 800, configurable: true });
    element.getBoundingClientRect = () => ({ top }) as DOMRect;
    content.getBoundingClientRect = () => ({ top: top + used }) as DOMRect;

    return element;
}

describe('restAfter', () => {
    const frames = (gap: number, count: number) => Array.from({ length: count }).reduce<number>((rested) => restAfter(rested, gap, false), 0);

    test('adds up the frames without a scroll, and starts over with one', () => {
        expect(frames(16, 20)).toBeGreaterThan(REST_MS);
        expect(restAfter(frames(16, 20), 16, true)).toBe(0);
    });

    test('doesn’t take a stall of the browser for a rest', () => {
        expect(frames(400, 2)).toBeLessThan(REST_MS);
    });
});

describe('scroll room', () => {
    test('makes a box taller than its content by what it is given', () => {
        const held = box(0);

        giveRoom(held, 2600);

        expect(held.style.height).toBe('3400px');
        expect(roomIn(held)).toBe(2600);
    });

    test('knows how much has been scrolled through, never more than there is', () => {
        const held = box(300);

        giveRoom(held, 200);

        expect(usedRoom(held)).toBe(200);
        expect(usedRoom(box(0, 400))).toBe(0);
    });

    test('is taken out of every box at once, and the page put back where it was in one go', () => {
        const [first, second] = [box(300), box(120)];

        giveRoom(first, 2600);
        giveRoom(second, 2600);
        takeBackRoom([first, second]);

        expect([first.style.height, second.style.height]).toEqual(['', '']);
        expect(scrollTo.mock.calls).toEqual([[{ top: 5000 - 420, behavior: 'instant' }]]);
    });

    test('is scrolled out of before it goes, so the page is never too short for where someone is', () => {
        const held = box(300);
        const heights: string[] = [];

        scrollTo.mockImplementation(() => heights.push(held.style.height));
        giveRoom(held, 2600);
        takeBackRoom([held]);

        expect(heights).toEqual(['3400px']);
    });

    test('doesn’t pass its own correction off as someone turning back', () => {
        const held = box(300);

        scrollTo.mockImplementation(({ top }: { top: number }) => setGlobal('scrollY', top));
        giveRoom(held, 2600);

        const before = scrolledSoFar();

        takeBackRoom([held]);

        expect(scrollY).toBe(4700);
        expect(scrolledSoFar()).toBe(before);
    });

    test('doesn’t take a box’s own padding for room it was given', () => {
        const padded = box(56);

        Object.defineProperty(padded, 'offsetHeight', { value: 912 });
        takeBackRoom([padded]);

        expect(roomIn(padded)).toBe(0);
        expect(scrollTo).not.toHaveBeenCalled();
    });

    test('never scrolls for room nobody used', () => {
        const held = box(0);

        giveRoom(held, 2600);
        takeBackRoom([held]);

        expect(held.style.height).toBe('');
        expect(scrollTo).not.toHaveBeenCalled();
    });
});
