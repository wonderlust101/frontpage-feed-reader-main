// useSavedFeedback: each change is said politely with whether it saved, and the Saved pill shows for 2s, never while
// this browser refuses to save.

import { withDom } from '../../../../helpers/dom';
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, jest, test } from 'bun:test';
import type { ReactNode } from 'react';
import { useSavedFeedback } from '../../../../../src/app/(app)/settings/_hooks/use-saved-feedback';
import { announcementText, FeedbackProvider, useFeedback } from '../../../../../src/components/feedback/feedback-store';
import { useTextSize } from '../../../../../src/features/preferences/hooks/use-reader-preferences';
import { restoreGlobals, setGlobal } from '../../../../helpers/globals';
import { BLOCKED_STORAGE, resetReadingSettings } from '../../../../helpers/reading-settings';

withDom();

afterEach(() => {
    jest.useRealTimers();
    restoreGlobals();
    resetReadingSettings();
});

function renderFeedback() {
    return renderHook(
        () => {
            const [, setSize] = useTextSize();

            return { feedback: useSavedFeedback(), said: useFeedback(announcementText), setSize };
        },
        { wrapper: ({ children }: { children: ReactNode }) => <FeedbackProvider>{children}</FeedbackProvider> },
    );
}

describe('useSavedFeedback', () => {
    test('shows Saved then hides after 2s, and a second change starts the 2s again', () => {
        jest.useFakeTimers();

        const { result } = renderFeedback();

        act(() => result.current.feedback.say('Size: 125%.'));
        expect(result.current.feedback.isShown).toBe(true);

        act(() => jest.advanceTimersByTime(1500));
        act(() => result.current.feedback.say('Size: 150%.'));
        act(() => jest.advanceTimersByTime(1500));
        expect(result.current.feedback.isShown).toBe(true);

        act(() => jest.advanceTimersByTime(600));
        expect(result.current.feedback.isShown).toBe(false);
    });

    test('announces "Size: 125%. Saved."', () => {
        const { result } = renderFeedback();

        act(() => result.current.feedback.say('Size: 125%.'));

        expect(result.current.said.trim()).toBe('Size: 125%. Saved.');
    });

    test('while storage is blocked it never shows Saved, and says "Not saved."', async () => {
        const { result } = renderFeedback();

        setGlobal('localStorage', BLOCKED_STORAGE);
        await act(async () => {
            result.current.setSize('125');
            result.current.feedback.say('Size: 125%.');
        });

        expect(result.current.said.trim()).toBe('Size: 125%. Not saved.');
        expect(result.current.feedback.isBlocked).toBe(true);
        expect(result.current.feedback.isShown).toBe(false);
    });
});
