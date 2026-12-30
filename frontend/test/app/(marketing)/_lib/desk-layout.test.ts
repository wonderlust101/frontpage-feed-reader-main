// Where the stickers lie in the hero, and the straight rows they line up in on the sample page.

import { describe, expect, test } from 'bun:test';
import { layDesk, type DeskPiece, type DeskView } from '../../../../src/app/(marketing)/_lib/desk-layout';

const VIEW: DeskView = {
    size: 'desktop',
    width: 1440,
    heroHeight: 900,
    screenHeight: 900,
    em: 16,
    words: [{ left: 400, right: 1040, top: 200, bottom: 700 }],
    title: { left: 500, right: 940, top: 990, bottom: 1015 },
    sheet: { left: 190, right: 1250, top: 1100, bottom: 1600 },
    holdsAt: 920,
};
const PHONE: DeskView = {
    ...VIEW, size: 'phone', width: 390, heroHeight: 844, screenHeight: 844, em: 11,
    words: [{ left: 20, right: 370, top: 110, bottom: 140 }, { left: 20, right: 370, top: 610, bottom: 640 }],
    title: { left: 16, right: 260, top: 950, bottom: 990 },
    sheet: { left: 16, right: 354, top: 1040, bottom: 1480 },
    holdsAt: 864,
};

const tab = (...spots: DeskPiece['spots']): DeskPiece => ({ kind: 'tab', width: 120, height: 40, spots });
const story = (...spots: DeskPiece['spots']): DeskPiece => ({ kind: 'story', width: 180, height: 150, spots });

describe('layDesk', () => {
    test('measures a spot from its corner, in the stickers’ own size', () => {
        const [topRight, bottomLeft] = layDesk([tab({ corner: 'tr', x: 5, y: 4, tilt: 8 }), tab({ corner: 'bl', x: 5, y: 4, tilt: -3 })], VIEW);

        expect(topRight?.home).toMatchObject({ x: 1360, y: 64, tilt: 8 });
        expect(bottomLeft?.home).toMatchObject({ x: 80, y: 836, tilt: -3 });
    });

    test('on the widest screens a spot is a share of the open space, so the stickers spread out', () => {
        const [piece] = layDesk([tab({ corner: 'tl', x: 50, y: 10, tilt: 0 })], { ...VIEW, size: 'wide' });

        expect(piece?.home).toMatchObject({ x: 200, y: 90 });
    });

    test('takes the next spot when the first would cover the words, and none when none is clear', () => {
        const onWords = { corner: 'tl', x: 40, y: 20, tilt: 0 } as const;
        const clear = { corner: 'tl', x: 5, y: 20, tilt: 0 } as const;
        const [moved, left] = layDesk([tab(onWords, clear), tab(onWords)], VIEW);

        expect(moved?.home.x).toBe(80);
        expect(left).toBeNull();
    });

    test('leaves out a sticker with no spot on this size of screen', () => {
        expect(layDesk([tab()], PHONE)).toEqual([null]);
    });

    test('keeps 8px clear of the words on a phone', () => {
        const [close, clear] = layDesk([tab({ corner: 'bl', x: 10, y: 16.5, tilt: 0 }), tab({ corner: 'bl', x: 10, y: 5, tilt: 0 })], PHONE);

        expect(close).toBeNull();
        expect(clear).not.toBeNull();
    });

    test('shows the top stories of a phone as a pair, or not at all', () => {
        const pair = layDesk([story({ corner: 'tl', x: -1, y: 2, tilt: 0 }), story({ corner: 'tr', x: -1, y: 14, tilt: 0 })], PHONE);

        expect(pair).toEqual([null, null]);
    });

    test('lines tabs, stories and the rest up in straight rows, inside the sheet and centred on it', () => {
        const placed = layDesk(
            [
                tab({ corner: 'tl', x: 5, y: 5, tilt: 4 }), tab({ corner: 'tr', x: 5, y: 5, tilt: 4 }), tab({ corner: 'bl', x: 5, y: 5, tilt: 4 }),
                story({ corner: 'tl', x: 5, y: 20, tilt: 4 }), story({ corner: 'tr', x: 5, y: 20, tilt: 4 }),
                { kind: 'topic', width: 80, height: 80, spots: [{ corner: 'br', x: 5, y: 5, tilt: 4 }] },
            ],
            VIEW,
        );
        const slots = placed.map((piece) => piece!.slot);
        const rows = [slots.slice(0, 3), slots.slice(3, 5), slots.slice(5)].map((row) => row.map((slot) => Math.round(slot.y)));

        expect(rows.map((row) => new Set(row).size)).toEqual([1, 1, 1]);
        expect(rows.flat()).toEqual(rows.flat().toSorted((a, b) => a - b));
        expect((Math.min(...slots.slice(0, 3).map((slot) => slot.x)) + Math.max(...slots.slice(0, 3).map((slot) => slot.x))) / 2).toBeCloseTo(720);
        expect(slots.every((slot) => slot.x > 190 && slot.x < 1250 && slot.y > 1100 && slot.y < 1600)).toBe(true);
    });

    test('round stickers of different sizes line up at one size', () => {
        const topic = (width: number, corner: 'tl' | 'tr'): DeskPiece => ({ kind: 'topic', width, height: width, spots: [{ corner, x: 5, y: 5, tilt: 0 }] });
        const [small, large] = layDesk([topic(80, 'tl'), topic(100, 'tr')], VIEW);

        expect(80 * small!.slot.scale).toBeCloseTo(100 * large!.slot.scale);
    });

    test('flies the low stickers and slides in the ones that have scrolled away', () => {
        const [high, low] = layDesk([tab({ corner: 'tl', x: 5, y: 5, tilt: 0 }), tab({ corner: 'bl', x: 5, y: 5, tilt: 0 })], VIEW);

        expect(high?.slidesFrom).not.toBeNull();
        expect(low?.slidesFrom).toBeNull();
    });

    test('takes a sticker around the title when its straight way would cross it', () => {
        const [piece] = layDesk([tab({ corner: 'bl', x: 35, y: 3, tilt: 0 })], VIEW);

        expect(piece?.lane).toBeLessThan(VIEW.title.left);
    });
});
