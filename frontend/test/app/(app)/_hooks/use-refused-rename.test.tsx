// useRefusedRename: a refused rename reopens its field at once, unless the reader is busy with something else (this
// screen's form or dialog, or another dialog open): then a toast says so, and its Try again reopens the field.

import { withDom } from '../../../helpers/dom';
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, jest, test } from 'bun:test';
import type { ReactNode } from 'react';
import { useRefusedRename } from '../../../../src/app/(app)/_hooks/use-refused-rename';
import { FeedbackProvider, useFeedbackStore } from '../../../../src/components/feedback/feedback-store';

withDom();

afterEach(() => document.body.querySelectorAll('dialog').forEach((dialog) => dialog.remove()));

function wrapper({ children }: { children: ReactNode }) {
    return <FeedbackProvider>{children}</FeedbackProvider>;
}

function renderRefuse(isBusy: boolean) {
    return renderHook(() => ({ refuse: useRefusedRename(() => isBusy), feedback: useFeedbackStore() }), { wrapper });
}

describe('useRefusedRename', () => {
    test('reopens the field at once when nothing else is going on', () => {
        const reopen = jest.fn();
        const { result } = renderRefuse(false);

        act(() => result.current.refuse('Design', 'You already have a category called that.', reopen));

        expect(reopen).toHaveBeenCalledTimes(1);
        expect(result.current.feedback.getState().queue.shown).toBeNull();
    });

    test('says so in a toast when the screen is busy, and Try again reopens the field', () => {
        const reopen = jest.fn();
        const { result } = renderRefuse(true);

        act(() => result.current.refuse('Design', 'You already have a category called that.', reopen));

        expect(reopen).not.toHaveBeenCalled();
        expect(result.current.feedback.getState().queue.shown).toMatchObject({
            tone: 'error',
            lead: 'Not renamed',
            name: 'Design',
            message: 'You already have a category called that.',
        });

        act(() => result.current.feedback.getState().queue.shown?.onRetry?.());

        expect(reopen).toHaveBeenCalledTimes(1);
        expect(result.current.feedback.getState().queue.shown).toBeNull();
    });

    test('says so in a toast while a dialog is open elsewhere on the page', () => {
        const reopen = jest.fn();
        const dialog = document.createElement('dialog');

        dialog.setAttribute('open', '');
        document.body.append(dialog);

        const { result } = renderRefuse(false);

        act(() => result.current.refuse('Design', 'Taken.', reopen));

        expect(reopen).not.toHaveBeenCalled();
        expect(result.current.feedback.getState().queue.shown?.lead).toBe('Not renamed');
    });
});
