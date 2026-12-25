// A form's errors as its reader sees them. The form library clears them as a submit starts, which would drop the alert and
// bring it back when that fails too, moving the whole form; here they stay until the answer is in.

import type { FieldErrors, FieldValues, FormState } from 'react-hook-form';
import { useHeld } from '@/lib/hooks/use-held';

interface FormErrors<T extends FieldValues> {
    errors: FieldErrors<T>;
    // New with each answer: FormAlert takes focus again for it, so the same words twice running are still heard.
    attempt: number;
}

export function useFormErrors<T extends FieldValues>({ errors, isSubmitting, submitCount }: FormState<T>, isLeaving = false): FormErrors<T> {
    return { errors: useHeld(errors, isSubmitting || isLeaving), attempt: submitCount };
}
