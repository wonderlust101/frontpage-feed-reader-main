// ReadingSettings: the whole page. Every setting shows at once in its own row; a change applies at once, is said
// politely and shows Saved; the preview names the length; blocked storage still applies the change and says so.

import { withDom } from '../../../../../helpers/dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { ReadingSettings } from '../../../../../../src/app/(app)/settings/reading/_components/reading-settings';
import { restoreGlobals, setGlobal } from '../../../../../helpers/globals';
import { BLOCKED_STORAGE, resetReadingSettings, WithFeedback } from '../../../../../helpers/reading-settings';

withDom();

afterEach(() => {
    restoreGlobals();
    resetReadingSettings();
});

function savedPill() {
    return document.querySelector('.saved-pill')?.className ?? '';
}

describe('ReadingSettings', () => {
    test('Typography, Appearance and Article lists in that order, every setting in its own row, then the reset', () => {
        render(<ReadingSettings />, { wrapper: WithFeedback });

        expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(['Typography', 'Appearance', 'Article lists', 'Reset']);
        expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
            'Text size',
            'Typeface',
            'Line spacing',
            'Line length',
            'Theme',
            'Contrast',
            'Motion',
            'List density',
        ]);
        expect(screen.queryByRole('button', { name: /^Size/ })).toBeNull();
        expect(screen.getByText('Reading preview').closest('figure')).not.toBeNull();
    });

    test('a change applies at once, shows Saved and is said politely', () => {
        render(<ReadingSettings />, { wrapper: WithFeedback });

        expect(savedPill()).toContain('opacity-0');
        fireEvent.click(screen.getByRole('button', { name: 'Larger text' }));

        expect(document.documentElement.dataset.textSize).toBe('125');
        expect(savedPill()).toContain('opacity-100');
        expect(screen.getByTestId('said').textContent).toBe('Text size: 125%. Saved.');
    });

    test('the typeface is a select, and its help is the chosen face\'s line', () => {
        render(<ReadingSettings />, { wrapper: WithFeedback });

        const select = screen.getByRole('combobox', { name: 'Typeface' });

        fireEvent.change(select, { target: { value: 'lexend' } });

        expect(document.documentElement.dataset.readingFace).toBe('lexend');
        expect(screen.getByTestId('said').textContent).toBe('Typeface: Lexend. Saved.');
        expect(select.getAttribute('aria-describedby')).toBeTruthy();
        expect(document.getElementById(select.getAttribute('aria-describedby') ?? '')?.textContent).toContain('Wide and open.');
    });

    test('the preview names the length in characters', () => {
        render(<ReadingSettings />, { wrapper: WithFeedback });

        expect(screen.getByText('Line length: Standard, about 69 characters a line.')).toBeDefined();

        fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Line length' })).getByRole('radio', { name: 'Wide' }));
        expect(screen.getByText('Line length: Wide, about 82 characters a line.')).toBeDefined();
    });

    test('with storage blocked a change still applies, Not saved shows, and the notice explains', async () => {
        setGlobal('localStorage', BLOCKED_STORAGE);
        render(<ReadingSettings />, { wrapper: WithFeedback });

        fireEvent.click(within(screen.getByRole('radiogroup', { name: 'List density' })).getByRole('radio', { name: 'Roomy' }));

        expect(document.documentElement.dataset.density).toBe('spacious');
        expect(screen.getByTestId('said').textContent).toBe('List density: Roomy. Not saved.');
        expect(await screen.findByText(/This browser isn't letting Frontpage save/)).toBeDefined();
        expect(savedPill()).toContain('opacity-0');
    });

    test('marks itself for the page\'s scroll padding', () => {
        const { container } = render(<ReadingSettings />, { wrapper: WithFeedback });

        expect(container.querySelector('[data-reading-page]')).not.toBeNull();
    });
});
