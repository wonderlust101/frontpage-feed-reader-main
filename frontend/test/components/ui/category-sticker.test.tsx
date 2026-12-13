// CategorySticker: the round identity sticker that opens a category's (or All items') list page.

import { render } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { CategorySticker } from '../../../src/components/ui/category-sticker';

describe('CategorySticker', () => {
    test('a reader category is its field and the glint, with no icon, hidden from assistive tech', () => {
        const sticker = render(<CategorySticker color="red" />).container.firstElementChild;

        expect(sticker?.getAttribute('aria-hidden')).toBe('true');
        expect(sticker?.querySelector('circle')?.getAttribute('fill')).toBe('red');
        expect(sticker?.querySelector('.category-sticker-glint')).toBeTruthy();
        expect(sticker?.querySelector('svg.lucide')).toBeNull();
    });

    test('a built-in entry (Uncategorized) carries its icon', () => {
        expect(render(<CategorySticker color="grey" icon="empty-inbox" />).container.querySelector('svg.lucide')).toBeTruthy();
    });
});
