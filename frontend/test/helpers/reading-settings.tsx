// The Reading page's test kit: the feedback store with a probe that shows what was announced and which toast is up, and
// a way back to every default (the settings' stores live for the test run, and a saved write clears "blocked").

import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { announcementText, FeedbackProvider, useFeedback } from '../../src/components/feedback/feedback-store';
import { useReadingSettings } from '../../src/features/preferences/hooks/use-reading-settings';
import { READING_DEFAULTS } from '../../src/features/preferences/reading-settings';

export function WithFeedback({ children }: { children: ReactNode }) {
    return (
        <FeedbackProvider>
            {children}
            <FeedbackProbe />
        </FeedbackProvider>
    );
}

function FeedbackProbe() {
    const said = useFeedback(announcementText);
    const toast = useFeedback((state) => state.queue.shown);

    return (
        <>
            <output data-testid="said">{said.trim()}</output>
            <output data-testid="toast" data-window={toast?.windowMs}>{toast ? `${toast.lead} ${toast.message}` : ''}</output>
            {/* The toast’s Undo, in a .toast and pressed as the shell’s Toast would. */}
            {toast?.onUndo && (
                <div className="toast">
                    <button type="button" onClick={toast.onUndo}>
                        Undo
                    </button>
                </div>
            )}
        </>
    );
}

export function resetReadingSettings() {
    const { result, unmount } = renderHook(useReadingSettings);

    act(() => result.current.setAll(READING_DEFAULTS));
    unmount();
}

// A storage that refuses every read and write, as a private window or blocked site data does.
export const BLOCKED_STORAGE = {
    getItem: () => {
        throw new DOMException('blocked', 'SecurityError');
    },
    setItem: () => {
        throw new DOMException('blocked', 'SecurityError');
    },
    removeItem: () => {
        throw new DOMException('blocked', 'SecurityError');
    },
};
