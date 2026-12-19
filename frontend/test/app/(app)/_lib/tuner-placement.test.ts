// tunerPlacement: the panel where the margin right of the reading column would still fit 22.5rem (21.5rem panel + 1rem gap)
// at 150% text, as the column widens about its centre, else the sheet, which 200% text always gets (FR-18).

import { describe, expect, test } from 'bun:test';
import { tunerPlacement } from '../../../../src/app/(app)/_lib/tuner-placement';

describe('tunerPlacement', () => {
    test('panel when the margin fits 22.5rem now and at 150%', () => {
        // 1920px at 100%: the 755px column gains 377px at 150%, half of it on the right, leaving 360px.
        expect(tunerPlacement({ freeMarginPx: 549, columnPx: 755, sizePercent: 100, remPx: 16 })).toBe('panel');
        // Already at 150%: no growth left.
        expect(tunerPlacement({ freeMarginPx: 360, columnPx: 1059, sizePercent: 150, remPx: 16 })).toBe('panel');
    });

    test('sheet when a size step would leave the panel no room, so it never flips under the pointer', () => {
        // 1440px at 100%: 360px fits today, but not once the 608px column grows.
        expect(tunerPlacement({ freeMarginPx: 360, columnPx: 608, sizePercent: 100, remPx: 16 })).toBe('sheet');
        expect(tunerPlacement({ freeMarginPx: 0, columnPx: 0, sizePercent: 100, remPx: 16 })).toBe('sheet');
    });

    test('sheet at 200% whatever the margin', () => {
        expect(tunerPlacement({ freeMarginPx: 2000, columnPx: 600, sizePercent: 200, remPx: 16 })).toBe('sheet');
    });

    test('the room is in rem: a larger root font size needs a wider margin', () => {
        expect(tunerPlacement({ freeMarginPx: 360, columnPx: 1059, sizePercent: 150, remPx: 20 })).toBe('sheet');
    });
});
