'use client';

// The token is removed from the address bar once read, so it doesn't linger in history. Success signs every session
// out, so the reader goes to sign-in with their email filled in.

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod/mini';
import { FormAlert } from '@/components/ui/form-alert';
import { PasswordField } from '@/components/ui/password-field';
import { SubmitButton } from '@/components/ui/submit-button';
import { TextLink } from '@/components/ui/text-link';
import { authClient } from '../auth-client';
import { authRequest } from '../auth-request';
import { authErrorMessage } from '../auth-errors';
import { RESET_PASSWORD_HEADINGS } from '../headings';
import { useAuthHeading } from '../hooks/use-auth-step';
import { useFormErrors } from '../hooks/use-form-errors';
import { useSayInvalid } from '../hooks/use-say-invalid';
import { resetPasswordSchema, NEW_PASSWORD_HINT } from '../schemas';

interface ResetPasswordFormProps {
    token: string;
}

type ResetValues = z.infer<typeof resetPasswordSchema>;

export function ResetPasswordForm({ token }: ResetPasswordFormProps) {
    const router = useRouter();
    const [linkExpired, setLinkExpired] = useState(false);

    const {
        register,
        handleSubmit,
        setError,
        resetField,
        formState,
    } = useForm<ResetValues>({ resolver: zodResolver(resetPasswordSchema), defaultValues: { password: '' }, reValidateMode: 'onChange' });
    const { isSubmitting } = formState;
    const { errors, attempt } = useFormErrors(formState);
    const sayInvalid = useSayInvalid();

    useAuthHeading(linkExpired ? RESET_PASSWORD_HEADINGS.expired : null);

    useEffect(() => {
        window.history.replaceState(null, '', '/reset-password');
    }, []);

    async function resetPassword({ password }: ResetValues) {
        const { failure } = await authRequest((fetchOptions) => authClient.resetPassword({ newPassword: password, token }, fetchOptions));

        if (failure) {
            resetField('password');
            setLinkExpired(failure.code === 'INVALID_TOKEN');
            setError('root', { message: authErrorMessage(failure) });

            return;
        }

        router.replace('/sign-in?reset=1');
    }

    return (
        <form noValidate method="post" onSubmit={handleSubmit(resetPassword, sayInvalid)} className="flex flex-col gap-6">
            {errors.root?.message && (
                <FormAlert
                    lead="Couldn’t change your password."
                    message={errors.root.message}
                    attempt={attempt}
                    action={
                        <TextLink href="/forgot-password" standalone className="text-ui">
                            Get a New Link
                        </TextLink>
                    }
                />
            )}

            <PasswordField
                aria-required
                id="password"
                label="New password"
                hint={NEW_PASSWORD_HINT}
                autoComplete="new-password"
                error={errors.password?.message}
                {...register('password')}
            />

            <SubmitButton pending={isSubmitting} pendingLabel="Saving…">
                Save New Password
            </SubmitButton>
        </form>
    );
}
