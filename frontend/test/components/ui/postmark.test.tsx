// Postmark: the "Open original" link, hidden on list rows by opacity alone so keyboard users can still Tab to it.

import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { Postmark } from '../../../src/components/ui/postmark';
import { withDom } from '../../helpers/dom';

withDom();

describe('Postmark', () => {
    test('is a focusable link named Open original that opens a new tab', () => {
        render(<Postmark href="https://example.com/a" />);

        const link = screen.getByRole('link', { name: 'Open original (opens in new tab)' });

        expect(link.getAttribute('href')).toBe('https://example.com/a');
        expect(link.getAttribute('target')).toBe('_blank');
        expect(link.getAttribute('rel')).toBe('noopener noreferrer');
        expect(link.getAttribute('title')).toBe('Open original');
        expect(link.className).not.toContain('opacity-0');
    });

    test('row reveal hides with opacity, never visibility or display', () => {
        render(<Postmark href="https://example.com/a" reveal="row" />);

        const classes = screen.getByRole('link').className.split(/\s+/);

        expect(classes).toContain('opacity-0');
        expect(classes).toContain('group-hover/row:opacity-100');
        // Keyboard focus in the row reveals it; a mouse click's focus doesn't, so it hides after a trip to the original.
        expect(classes).toContain('group-has-focus-visible/row:opacity-100');
        expect(classes).not.toContain('group-focus-within/row:opacity-100');
        expect(classes).toContain('pointer-coarse:opacity-100');
        expect(classes).not.toContain('invisible');
        expect(classes).not.toContain('hidden');
    });
});
