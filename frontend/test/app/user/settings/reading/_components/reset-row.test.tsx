// ResetRow: what a reset would change, the button, and the toast whose Undo puts every setting back.

import { withDom } from '../../../../../helpers/dom';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { ResetRow } from '../../../../../../src/app/user/settings/reading/_components/reset-row';
import { useReadingSettings } from '../../../../../../src/features/preferences/hooks/use-reading-settings';
import { READING_DEFAULTS } from '../../../../../../src/features/preferences/reading-settings';
import { resetReadingSettings, WithFeedback } from '../../../../../helpers/reading-settings';

withDom();

afterEach(resetReadingSettings);

function Row({ isBlocked = false }: { isBlocked?: boolean }) {
    const { values, setAll } = useReadingSettings();

    return <ResetRow values={values} setAll={setAll} isBlocked={isBlocked} />;
}

describe('ResetRow', () => {
    test('disabled as "You\'re on the default settings" with nothing changed', () => {
        render(<Row />, { wrapper: WithFeedback });

        const button = screen.getByRole('button', { name: "You're on the default settings" });

        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(screen.queryByRole('listitem')).toBeNull();

        fireEvent.click(button);
        expect(screen.getByTestId('toast').textContent).toBe('');
    });

    test('Reset 3 changed settings returns all to default and Undo restores them, Motion included', () => {
        const changed = { ...READING_DEFAULTS, face: 'lexend', spacing: 'loose', motion: 'reduce' } as const;
        const { result } = renderHook(useReadingSettings);

        act(() => result.current.setAll(changed));
        render(<Row />, { wrapper: WithFeedback });

        expect(screen.getAllByRole('listitem').map((tag) => tag.textContent)).toEqual(['Typeface: Lexend → Onest', 'Spacing: Loose → Normal', 'Motion: Reduced → Device']);

        fireEvent.click(screen.getByRole('button', { name: 'Reset 3 changed settings' }));

        expect(result.current.values).toEqual(READING_DEFAULTS);
        expect(document.documentElement.dataset.motion).toBeUndefined();
        expect(screen.getByTestId('toast').textContent).toBe('Reset. Typeface, Spacing, and Motion back to default.');
        expect(screen.getByRole('button', { name: "You're on the default settings" })).toBeDefined();

        fireEvent.click(screen.getByRole('button', { name: 'Undo' }));

        expect(result.current.values).toEqual(changed);
        expect(document.documentElement.dataset.motion).toBe('reduce');
    });

    test('one changed setting reads singular', () => {
        const { result } = renderHook(useReadingSettings);

        act(() => result.current.set('size', '150'));
        render(<Row />, { wrapper: WithFeedback });

        expect(screen.getByRole('button', { name: 'Reset 1 changed setting' })).toBeDefined();
    });

    test('the note says where the settings live: this device, or only this tab while storage is blocked', () => {
        const { unmount } = render(<Row />, { wrapper: WithFeedback });

        expect(screen.getByText(/^Only on this device\. Undo stays for 10 seconds/)).toBeDefined();
        unmount();

        render(<Row isBlocked />, { wrapper: WithFeedback });
        expect(screen.getByText(/^Only in this tab, since this browser isn't saving\. Undo stays/)).toBeDefined();
    });
});
