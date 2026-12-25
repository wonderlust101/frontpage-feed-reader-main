// A form-level error that takes focus when it appears. Keyed by its message and attempt, so each answer is a fresh notice that
// screen reader and keyboard users hear at once.

import type { ReactNode } from 'react';
import { FormNotice } from './form-notice';

interface FormAlertProps {
    lead: string;
    message: string;
    // Which try it answers: the same message for the next one takes focus again.
    attempt?: number;
    action?: ReactNode;
}

export function FormAlert({ lead, message, attempt = 0, action }: FormAlertProps) {
    return (
        <FormNotice key={`${attempt} ${message}`} tone="error" icon="error" lead={lead} action={action} takesFocus>
            {message}
        </FormNotice>
    );
}
