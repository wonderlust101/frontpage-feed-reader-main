// ReadingHeader: the title, the per-device line with the Saved slot after it, and the notice while storage is blocked.

import { withDom } from '../../../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { ReadingHeader } from '../../../../../../src/app/(app)/settings/reading/_components/reading-header';

withDom();

function pills() {
    return [...document.querySelectorAll('.status-pill')].map((pill) => ({ text: pill.textContent, className: pill.className }));
}

describe('ReadingHeader', () => {
    test('the title and the per-device line, with no summary of the settings', () => {
        render(<ReadingHeader isSavedShown={false} isBlocked={false} />);

        expect(screen.getByRole('heading', { level: 1, name: 'Reading' })).toBeDefined();
        expect(screen.queryByText('Default settings')).toBeNull();
        expect(screen.getByText('Each device keeps its own reading settings, so your phone and laptop can differ.')).toBeDefined();
    });

    test('both pills are always in the slot; Saved fades in while shown, Not saved stays hidden', () => {
        render(<ReadingHeader isSavedShown isBlocked={false} />);

        const [saved, notSaved] = pills();

        expect(saved?.text).toBe('Saved');
        expect(saved?.className).toContain('opacity-100');
        expect(notSaved?.text).toBe('Not saved');
        expect(notSaved?.className).toContain('invisible');
        expect(screen.queryByText(/isn’t letting Frontpage save/)).toBeNull();
    });

    test('shows the storage notice and the Not saved pill when storage is blocked', () => {
        render(<ReadingHeader isSavedShown={false} isBlocked />);

        const [saved, notSaved] = pills();

        expect(saved?.className).toContain('opacity-0');
        expect(notSaved?.className).not.toContain('invisible');
        expect(screen.getByText(/This browser isn’t letting Frontpage save\. Your settings work until you close this tab\./)).toBeDefined();
        expect(screen.getByText(/Reloading resets them, so you’ll need to set them once more\.$/)).toBeDefined();
        expect(screen.queryByRole('link')).toBeNull();
    });
});
