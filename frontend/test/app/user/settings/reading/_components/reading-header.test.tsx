// ReadingHeader: the title, the live line with the Saved slot after it, and the notice while storage is blocked.

import { withDom } from '../../../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { ReadingHeader } from '../../../../../../src/app/user/settings/reading/_components/reading-header';
import { READING_DEFAULTS } from '../../../../../../src/features/preferences/reading-settings';

withDom();

function pills() {
    return [...document.querySelectorAll('.status-pill')].map((pill) => ({ text: pill.textContent, className: pill.className }));
}

describe('ReadingHeader', () => {
    test('live line reads "Default settings"', () => {
        render(<ReadingHeader values={READING_DEFAULTS} isSavedShown={false} isBlocked={false} />);

        expect(screen.getByRole('heading', { level: 1, name: 'Reading' })).toBeDefined();
        expect(screen.getByText('Default settings')).toBeDefined();
        expect(screen.getByText('Each device keeps its own reading settings, so your phone and laptop can differ.')).toBeDefined();
    });

    test('lists what differs from default', () => {
        render(<ReadingHeader values={{ ...READING_DEFAULTS, size: '125', theme: 'dark' }} isSavedShown={false} isBlocked={false} />);

        expect(screen.getByText('Text 125% · Dark theme')).toBeDefined();
    });

    test('both pills are always in the slot; Saved fades in while shown, Not saved stays hidden', () => {
        render(<ReadingHeader values={READING_DEFAULTS} isSavedShown isBlocked={false} />);

        const [saved, notSaved] = pills();

        expect(saved?.text).toBe('Saved');
        expect(saved?.className).toContain('opacity-100');
        expect(notSaved?.text).toBe('Not saved');
        expect(notSaved?.className).toContain('invisible');
        expect(screen.queryByText(/isn't letting Frontpage save/)).toBeNull();
    });

    test('shows the storage notice and the Not saved pill when storage is blocked', () => {
        render(<ReadingHeader values={READING_DEFAULTS} isSavedShown={false} isBlocked />);

        const [saved, notSaved] = pills();

        expect(saved?.className).toContain('opacity-0');
        expect(notSaved?.className).not.toContain('invisible');
        expect(screen.getByText(/This browser isn't letting Frontpage save\. Your settings work until you close this tab\./)).toBeDefined();
        expect(screen.getByText(/reloading resets them, so set them again after\./)).toBeDefined();

        const help = screen.getByRole('link', { name: 'How to allow site data' });

        expect(help.getAttribute('target')).toBe('_blank');
    });
});
