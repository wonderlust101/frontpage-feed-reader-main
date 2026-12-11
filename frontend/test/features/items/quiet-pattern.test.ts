// quietShapes and stickerTilt: the picture fallback's shapes and its sticker's lean, both stable for an article.

import { describe, expect, test } from 'bun:test';
import { quietShapes, stickerTilt } from '../../../src/features/items/quiet-pattern';

describe('quietShapes', () => {
    test('the same seed draws the same shapes', () => {
        expect(quietShapes('a', 300, 200)).toEqual(quietShapes('a', 300, 200));
    });

    test('another seed draws other shapes', () => {
        expect(quietShapes('a', 300, 200)).not.toEqual(quietShapes('b', 300, 200));
    });

    // The approved mock's maths (shape/d3t/base.js), run on the seed 'a' as its title: the port draws exactly what was picked.
    test('draws the approved mock\'s shapes', () => {
        const shapes = quietShapes('a', 300, 200);

        expect(shapes.map((shape) => shape.kind)).toEqual(['circle', 'circle', 'ring', 'lozenge', 'ring', 'circle', 'circle']);
        expect(shapes[0]).toEqual({ kind: 'circle', cx: 0.7372439842378925, cy: 60.57309539084002, r: 36.204981846830336, opacity: 0.25, rotate: 0 });
        expect(shapes[2]).toEqual({ kind: 'ring', cx: 125.89569954476119, cy: 19.34816586754665, r: 49.570984529876604, opacity: 0.7, rotate: 0 });
        expect(shapes[3]).toEqual({ kind: 'lozenge', cx: 97.75821217231369, cy: 148.18132005081574, r: 47.20613292102056, opacity: 0.275, rotate: -33 });
    });

    test('always 7 shapes, each centred in the box and no wider than the mock allows', () => {
        for (const seed of ['a', 'b', 'item-1', '00000000-0000-4000-8000-000000000001', '']) {
            const shapes = quietShapes(seed, 300, 100);

            expect(shapes).toHaveLength(7);

            for (const shape of shapes) {
                expect(shape.cx).toBeGreaterThanOrEqual(0);
                expect(shape.cx).toBeLessThanOrEqual(300);
                expect(shape.cy).toBeGreaterThanOrEqual(0);
                expect(shape.cy).toBeLessThanOrEqual(100);
                // 18 + up to 35% of the height; a ring is drawn at 0.6 of that.
                expect(shape.r).toBeGreaterThanOrEqual(shape.kind === 'ring' ? 18 * 0.6 : 18);
                expect(shape.r).toBeLessThanOrEqual(18 + 100 * 0.35);
                expect(Math.abs(shape.rotate)).toBeLessThanOrEqual(40);
            }
        }
    });

    test('circles take 0.25, 0.4 or 0.55; lozenges half that; rings 0.7', () => {
        const shapes = ['a', 'b', 'c', 'd', 'e', 'f'].flatMap((seed) => quietShapes(seed, 300, 200));
        const opacities = (kind: string) => new Set(shapes.filter((shape) => shape.kind === kind).map((shape) => shape.opacity));

        expect([...opacities('circle')].every((opacity) => [0.25, 0.4, 0.55].includes(opacity))).toBe(true);
        expect([...opacities('lozenge')].every((opacity) => [0.125, 0.2, 0.275].includes(opacity))).toBe(true);
        expect([...opacities('ring')]).toEqual([0.7]);
    });
});

describe('stickerTilt', () => {
    test('leans -6, -3, 3 or 6 degrees, and every one turns up', () => {
        const tilts = new Set(Array.from({ length: 1000 }, (_, index) => stickerTilt(`item-${index}`)));

        expect([...tilts].sort((a, b) => a - b)).toEqual([-6, -3, 3, 6]);
    });

    // The mock's lean for the same strings.
    test('the same article always leans the same way', () => {
        expect(['a', 'b', 'item-1', '00000000-0000-4000-8000-000000000001'].map(stickerTilt)).toEqual([3, 6, 3, -6]);
    });
});
