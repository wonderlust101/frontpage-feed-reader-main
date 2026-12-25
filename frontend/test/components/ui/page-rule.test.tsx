// PageRule: the page's colour, or the thin ink rule for a page with none.

import { render } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { PageRule } from '../../../src/components/ui/page-rule';

describe('PageRule', () => {
    test('No color draws a 1.5px ink rule in the same 3px box, so a byline keeps its height', () => {
        const { container } = render(<PageRule color="var(--color-field-none)" />);
        const rule = container.firstElementChild as HTMLElement;

        expect(rule.className).toContain('h-[3px]');
        expect(rule.className).toContain('border-t-[1.5px]');
        expect(rule.className).toContain('border-rule');
        expect(rule.style.background).toBe('');
    });

    test('any other colour keeps its fill', () => {
        const { container } = render(<PageRule color="var(--color-field-coral)" />);

        expect((container.firstElementChild as HTMLElement).style.background).toBe('var(--color-field-coral)');
    });
});
