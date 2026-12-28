'use client';

import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { isFieldFocused } from '@/lib/is-field-focused';

// Says a field's error aloud when that field already has the focus: Enter was pressed in it.
export function useSayError(): (field: string, message: string | undefined) => void {
    const { announce } = useFeedbackActions();

    return (field, message) => {
        if (message && isFieldFocused(field))
            announce(message);
    };
}
