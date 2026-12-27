// How large the sample sheet is drawn and how many stories it shows: as large as the width allows, then as many as fit.

import { describe, expect, test } from 'bun:test';
import { fitSheet } from '../../../../src/app/(marketing)/_lib/fit-sheet';

// A screen with room for a sheet this tall, where a story is 100px and everything else 300px, all of it scaled.
const roomFor = (height: number) => (scale: number, stories: number) => (300 + stories * 100) * scale <= height;

describe('fitSheet', () => {
    test('shows as many stories as fit, up to six', () => {
        expect(fitSheet(1440, roomFor(620))).toEqual({ scale: 1, stories: 3 });
        expect(fitSheet(1440, roomFor(5000))).toEqual({ scale: 1, stories: 6 });
    });

    test('draws the sheet larger on a wide screen, up to 1.36 times', () => {
        expect(fitSheet(2220, roomFor(5000)).scale).toBeCloseTo(1.2);
        expect(fitSheet(3840, roomFor(5000)).scale).toBe(1.36);
    });

    test('gives up size before it goes under three stories', () => {
        const halfway = fitSheet(2516, roomFor(720));

        expect(halfway.scale).toBeCloseTo(1.18);
        expect(halfway.stories).toBe(3);
        expect(fitSheet(2516, roomFor(620))).toEqual({ scale: 1, stories: 3 });
    });

    test('keeps two stories where three never fit, larger if that fits', () => {
        expect(fitSheet(2516, (scale, stories) => stories === 2 && scale > 1.3)).toEqual({ scale: 1.36, stories: 2 });
        expect(fitSheet(1440, () => false)).toEqual({ scale: 1, stories: 2 });
    });

    test('leaves a phone’s sheet alone', () => {
        expect(fitSheet(760, () => true)).toEqual({ scale: 1, stories: 2 });
    });
});
