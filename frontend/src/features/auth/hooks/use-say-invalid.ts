import 'client-only';
import { use } from 'react';
import type { FieldErrors } from 'react-hook-form';
import { isFieldFocused } from '@/lib/is-field-focused';
import { SayContext } from './use-auth-step';

// Says a form's error aloud when its field already has the focus: after Enter in it, or a pasted code. Only the first one,
// which is the field that gets the focus otherwise.
export function useSayInvalid(): (errors: FieldErrors) => void {
    const say = use(SayContext);

    return (errors) => {
        const [name, error] = Object.entries(errors)[0] ?? [];

        if (name && typeof error?.message === 'string' && isFieldFocused(name))
            say?.(error.message);
    };
}
