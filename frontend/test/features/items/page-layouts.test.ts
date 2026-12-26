// The three layouts' names and glyphs, shared by the reader and the landing.

import { PAGE_LAYOUTS } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import { LAYOUT_ICONS, layoutName } from '../../../src/features/items/page-layouts';

describe('page layouts', () => {
    test('are named', () => {
        expect(PAGE_LAYOUTS.map(layoutName)).toEqual(['List', 'Media', 'Cards']);
    });

    test('each have a glyph of their own', () => {
        expect(new Set(PAGE_LAYOUTS.map((layout) => LAYOUT_ICONS[layout])).size).toBe(PAGE_LAYOUTS.length);
    });
});
