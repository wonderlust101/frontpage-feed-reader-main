// The picture of an article without one: its pattern and its feed's sticker, in the box a loaded picture would have.

import { withDom } from '../../../helpers/dom';
import { render } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { ItemPicture } from '../../../../src/features/items/components/item-picture';
import { QuietPicture } from '../../../../src/features/items/components/quiet-picture';

withDom();

const SHARED = { seed: 'a', color: 'red', sticker: { feedId: 'f', title: 'Sunday Skillet', iconUrl: null }, ratio: '3/2', stickerSize: 'card' } as const;

describe('QuietPicture', () => {
    test('is exactly what an article without a picture shows', () => {
        const quiet = render(<QuietPicture {...SHARED} />).container.innerHTML;
        const item = render(<ItemPicture src={null} {...SHARED} />).container.innerHTML;

        expect(quiet).toBe(item);
        expect(quiet).toContain('data-state="none"');
    });
});
