// Marks every match of a search in a piece of text, and nothing without a search.

import { describe, expect, test } from 'bun:test';
import { render } from '@testing-library/react';
import { MarkedText } from '@/components/app-shell/search/marked-text';

describe('MarkedText', () => {
    test('marks each match, whatever its case', () => {
        const { container } = render(<MarkedText text="CSS-Tricks and css" query="css" />);

        expect([...container.querySelectorAll('mark')].map((mark) => mark.textContent)).toEqual(['CSS', 'css']);
        expect(container.textContent).toBe('CSS-Tricks and css');
    });

    test('a blank search marks nothing', () => {
        const { container } = render(<MarkedText text="CSS-Tricks" query=" " />);

        expect(container.querySelector('mark')).toBeNull();
    });
});
