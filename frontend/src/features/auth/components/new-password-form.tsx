'use client';

// One new password: from a reset link, or for an account confirmed in a browser that didn't sign up.

import { zodResolver } from '@hookform/resolvers/zod';
import type { ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod/mini';
import { FormAlert } from '@/components/ui/form-alert';
import { PasswordField } from '@/components/ui/password-field';
import { SubmitButton } from '@/components/ui/submit-button';
import { authErrorMessage } from '../auth-errors';
import type { AuthFailure } from '../auth-request';
import { useFormErrors } from '../hooks/use-form-errors';
import { useSayInvalid } from '../hooks/use-say-invalid';
import { NEW_PASSWORD_HINT, resetPasswordSchema } from '../schemas';

type NewPasswordValues = z.infer<typeof resetPasswordSchema>;

interface NewPasswordFormProps {
    label: string;
    submitLabel: string;
    errorLead: string;
    errorAction: ReactNode;
    describedBy?: string;
    // Set once the reader is on their way: the button stays busy while the next page loads.
    leaving?: boolean;
    // Answers with what went wrong, or null.
    onSave: (password: string) => Promise<AuthFailure | null>;
}

export const NEW_PASSWORD_FIELD_ID = 'password';

export function NewPasswordForm({ label, submitLabel, errorLead, errorAction, describedBy, leaving = false, onSave }: NewPasswordFormProps) {
    const {
        register,
        handleSubmit,
        setError,
        resetField,
        formState,
    } = useForm<NewPasswordValues>({ resolver: zodResolver(resetPasswordSchema), defaultValues: { password: '' }, reValidateMode: 'onChange' });
    const { isSubmitting } = formState;
    const { errors, attempt } = useFormErrors(formState, leaving);
    const sayInvalid = useSayInvalid();

    async function save({ password }: NewPasswordValues) {
        const failure = await onSave(password);

        if (failure) {
            resetField('password');
            setError('root', { message: authErrorMessage(failure) });
        }
    }

    return (
        <form noValidate method="post" onSubmit={handleSubmit(save, sayInvalid)} className="flex flex-col gap-6">
            {errors.root?.message && <FormAlert lead={errorLead} message={errors.root.message} attempt={attempt} action={errorAction} />}

            <PasswordField
                aria-required
                id={NEW_PASSWORD_FIELD_ID}
                label={label}
                hint={NEW_PASSWORD_HINT}
                autoComplete="new-password"
                error={errors.password?.message}
                describedBy={describedBy}
                {...register('password')}
            />

            <SubmitButton pending={isSubmitting || leaving} pendingLabel="Saving…">
                {submitLabel}
            </SubmitButton>
        </form>
    );
}
