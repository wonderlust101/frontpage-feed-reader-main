'use client';

import { useFeedbackActions } from '@/components/feedback/feedback-store';

// Says a field's error aloud when that field already has the focus (Enter was pressed in it): focus has nowhere to move,
// so a screen reader would stay silent. Otherwise the field gets the focus, and its error is read with it.
export function useSayError(): (field: string, message: string | undefined) => void {
    const { announce } = useFeedbackActions();

    return (field, message) => {
        const focused = document.activeElement;

        if (message && focused instanceof HTMLInputElement && focused.name === field)
            announce(message);
    };
}
