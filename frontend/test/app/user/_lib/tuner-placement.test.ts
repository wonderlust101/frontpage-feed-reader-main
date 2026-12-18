// tunerPlacement: the panel where the margin right of the reading column fits 22.5rem (21.5rem panel + 1rem gap), else the
// sheet, which 200% text always gets (FR-18).

import { describe, expect, test } from 'bun:test';
import { tunerPlacement } from '../../../../src/app/user/_lib/tuner-placement';

describe('tunerPlacement', () => {
    test('panel when the margin fits 22.5rem', () => {
        expect(tunerPlacement({ freeMarginPx: 380, remPx: 16, isTextAt200: false })).toBe('panel');
    });

    test("sheet when it doesn't", () => {
        expect(tunerPlacement({ freeMarginPx: 359, remPx: 16, isTextAt200: false })).toBe('sheet');
        expect(tunerPlacement({ freeMarginPx: 0, remPx: 16, isTextAt200: false })).toBe('sheet');
    });

    test('sheet at 200% whatever the margin', () => {
        expect(tunerPlacement({ freeMarginPx: 2000, remPx: 16, isTextAt200: true })).toBe('sheet');
    });

    test('exactly 22.5rem fits', () => {
        expect(tunerPlacement({ freeMarginPx: 360, remPx: 16, isTextAt200: false })).toBe('panel');
        // In rem: a larger root font size needs a wider margin.
        expect(tunerPlacement({ freeMarginPx: 360, remPx: 20, isTextAt200: false })).toBe('sheet');
    });
});
