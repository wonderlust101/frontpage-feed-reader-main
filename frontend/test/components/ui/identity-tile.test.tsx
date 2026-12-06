// The identity tiles that open a list page's title.

import { withDom } from '../../helpers/dom';
import { render } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { CategoryTile } from '../../../src/components/ui/identity-tile';

withDom();

describe('CategoryTile', () => {
    test('a reader category is the field colour alone', () => {
        const { container } = render(<CategoryTile color="red" />);

        expect(container.querySelector('svg')).toBeNull();
    });

    test('a built-in category (Uncategorized) carries its icon, hidden from assistive tech', () => {
        const { container } = render(<CategoryTile color="grey" icon="empty-inbox" />);
        const tile = container.firstElementChild;

        expect(tile?.querySelector('svg')).toBeTruthy();
        expect(tile?.getAttribute('aria-hidden')).toBe('true');
    });
});
