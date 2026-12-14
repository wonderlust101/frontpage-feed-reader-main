// NewCategoryButton: the "+" says whether its editor is open.

import { withDom } from '../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { NewCategoryButton } from '../../../../src/features/categories/components/new-category';

withDom();

describe('NewCategoryButton', () => {
    test('the "+" is named and says whether its editor is open', () => {
        const { rerender } = render(<NewCategoryButton expanded={false} />);

        expect(screen.getByRole('button', { name: 'New category' }).getAttribute('aria-expanded')).toBe('false');

        rerender(<NewCategoryButton expanded />);

        expect(screen.getByRole('button', { name: 'New category' }).getAttribute('aria-expanded')).toBe('true');
    });
});
