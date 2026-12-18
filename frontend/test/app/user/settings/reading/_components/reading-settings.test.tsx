// ReadingSettings: the whole page. A change applies at once, is said politely and shows Saved; Length widens the sample;
// blocked storage still applies the change and says so.

import { withDom } from '../../../../../helpers/dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { ReadingSettings } from '../../../../../../src/app/user/settings/reading/_components/reading-settings';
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
    test('Text, Display and Lists in that order, then the reset', () => {
        render(<ReadingSettings />, { wrapper: WithFeedback });

        expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(['Text', 'Display', 'Lists', 'Reset will change']);
        expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(['Theme', 'Contrast', 'Motion', 'Room between articles']);
    });

    test('a change applies at once, shows Saved and is said politely', () => {
        render(<ReadingSettings />, { wrapper: WithFeedback });

        expect(savedPill()).toContain('opacity-0');
        fireEvent.click(screen.getByRole('radio', { name: '125%' }));

        expect(document.documentElement.dataset.textSize).toBe('125');
        expect(savedPill()).toContain('opacity-100');
        expect(screen.getByTestId('said').textContent).toBe('Size: 125%. Saved.');
        expect(screen.getByText('Text 125%')).toBeDefined();
    });

    test('Length opens the sample across the full width, naming the length in characters', () => {
        const { container } = render(<ReadingSettings />, { wrapper: WithFeedback });
        const text = container.querySelector('.reading-text');

        expect(text?.hasAttribute('data-length-open')).toBe(false);
        fireEvent.click(screen.getByRole('button', { name: /^Length/ }));

        expect(text?.hasAttribute('data-length-open')).toBe(true);
        expect(screen.getByText('Line length: Standard, about 69 characters a line.')).toBeDefined();

        fireEvent.click(within(screen.getByRole('group', { name: 'Line length' })).getByRole('radio', { name: 'Wide' }));
        expect(screen.getByText('Line length: Wide, about 82 characters a line.')).toBeDefined();
    });

    test('with storage blocked a change still applies, Not saved shows, and the notice explains', async () => {
        setGlobal('localStorage', BLOCKED_STORAGE);
        render(<ReadingSettings />, { wrapper: WithFeedback });

        fireEvent.click(within(screen.getByRole('group', { name: 'Room between articles' })).getByRole('radio', { name: 'Roomy' }));

        expect(document.documentElement.dataset.density).toBe('spacious');
        expect(screen.getByTestId('said').textContent).toBe('Room between articles: Roomy. Not saved.');
        expect(await screen.findByText(/This browser isn't letting Frontpage save/)).toBeDefined();
        expect(savedPill()).toContain('opacity-0');
        expect(screen.getByText(/^Only in this tab/)).toBeDefined();
    });

    test('marks itself for the page\'s scroll padding', () => {
        const { container } = render(<ReadingSettings />, { wrapper: WithFeedback });

        expect(container.querySelector('[data-reading-page]')).not.toBeNull();
    });
});
