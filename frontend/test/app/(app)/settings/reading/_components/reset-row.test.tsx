// ResetRow: how many settings differ, Reset to defaults, and the toast whose Undo puts every setting back.

import { withDom } from '../../../../../helpers/dom';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { UNDO_WINDOW_MS } from '../../../../../../src/components/feedback/toast-queue';
import { ResetRow } from '../../../../../../src/app/(app)/settings/reading/_components/reset-row';
import { useReadingSettings } from '../../../../../../src/features/preferences/hooks/use-reading-settings';
import { READING_DEFAULTS } from '../../../../../../src/features/preferences/reading-settings';
import { resetReadingSettings, WithFeedback } from '../../../../../helpers/reading-settings';

withDom();

afterEach(resetReadingSettings);

function Row() {
    const { values, setAll } = useReadingSettings();

    return <ResetRow values={values} setAll={setAll} />;
}

describe('ResetRow', () => {
    test('with nothing changed it says so and Reset to defaults does nothing', () => {
        render(<Row />, { wrapper: WithFeedback });

        const button = screen.getByRole('button', { name: 'Reset to Defaults' });

        expect(screen.getByText('Everything’s set to default.')).toBeDefined();
        expect(button.getAttribute('aria-disabled')).toBe('true');

        fireEvent.click(button);
        expect(screen.getByTestId('toast').textContent).toBe('');
    });

    test('Reset to defaults with 3 changed returns all to default and Undo restores them, Motion included', () => {
        const changed = { ...READING_DEFAULTS, face: 'lexend', spacing: 'loose', motion: 'reduce' } as const;
        const { result } = renderHook(useReadingSettings);

        act(() => result.current.setAll(changed));
        render(<Row />, { wrapper: WithFeedback });

        expect(screen.getByText('You’ve changed 3 settings.')).toBeDefined();

        fireEvent.click(screen.getByRole('button', { name: 'Reset to Defaults' }));

        expect(result.current.values).toEqual(READING_DEFAULTS);
        expect(document.documentElement.dataset.motion).toBeUndefined();
        expect(screen.getByTestId('toast').textContent).toBe('Reset Typeface, Line spacing, and Motion back to default.');
        // As long as for the other changes to several things at once.
        expect(screen.getByTestId('toast').dataset.window).toBe(String(UNDO_WINDOW_MS));
        expect(screen.getByText('Everything’s set to default.')).toBeDefined();

        fireEvent.click(screen.getByRole('button', { name: 'Undo' }));

        expect(result.current.values).toEqual(changed);
        expect(document.documentElement.dataset.motion).toBe('reduce');
    });

    test('Undo takes its toast away, says what it put back and returns focus to Reset', () => {
        const { result } = renderHook(useReadingSettings);

        act(() => result.current.setAll({ ...READING_DEFAULTS, spacing: 'loose' }));
        render(<Row />, { wrapper: WithFeedback });
        fireEvent.click(screen.getByRole('button', { name: 'Reset to Defaults' }));

        const undo = screen.getByRole('button', { name: 'Undo' });

        act(() => undo.focus());
        fireEvent.click(undo);

        expect(result.current.values.spacing).toBe('loose');
        expect(screen.getByTestId('toast').textContent).toBe('');
        expect(screen.getByTestId('said').textContent).toBe('Put back: Line spacing.');
        expect(document.activeElement === screen.getByRole('button', { name: 'Reset to Defaults' })).toBe(true);
    });

    test('one changed setting reads singular', () => {
        const { result } = renderHook(useReadingSettings);

        act(() => result.current.set('size', '150'));
        render(<Row />, { wrapper: WithFeedback });

        expect(screen.getByText('You’ve changed 1 setting.')).toBeDefined();
    });
});
