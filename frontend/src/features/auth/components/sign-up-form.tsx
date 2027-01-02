'use client';

// The verify page gets the address through sessionStorage, not the URL. An email that already has an account gets
// links to sign in or reset, and either one carries the email over.

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useLayoutEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod/mini';
import { FormAlert } from '@/components/ui/form-alert';
import { PasswordField } from '@/components/ui/password-field';
import { SubmitButton } from '@/components/ui/submit-button';
import { TextField } from '@/components/ui/text-field';
import { TextLink } from '@/components/ui/text-link';
import { useHasLeft } from '@/lib/hooks/use-has-left';
import { authClient } from '../auth-client';
import { authRequest } from '../auth-request';
import { forgetPendingEmail, rememberPendingEmail, rememberSignInEmail } from '../email-storage';
import { authErrorMessage } from '../auth-errors';
import { signUpSchema, NEW_PASSWORD_HINT } from '../schemas';
import { useFormErrors } from '../hooks/use-form-errors';
import { useSayInvalid } from '../hooks/use-say-invalid';
import { EmailField } from './email-field';

type SignUpValues = z.infer<typeof signUpSchema>;

const EMAIL_TAKEN_CODES = ['USER_ALREADY_EXISTS', 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL'];

export function SignUpForm() {
    const router = useRouter();
    const [takenEmail, setTakenEmail] = useState<string | null>(null);
    // Set once the account is made: the button stays busy while the next page loads, so a second press can't say it failed.
    const [leaving, setLeaving] = useState(false);

    const {
        register,
        handleSubmit,
        setError,
        reset,
        formState,
    } = useForm<SignUpValues>({ resolver: zodResolver(signUpSchema), defaultValues: { name: '', email: '', password: '' }, reValidateMode: 'onChange' });
    const { isSubmitting } = formState;
    const { errors, attempt } = useFormErrors(formState, leaving);
    const sayInvalid = useSayInvalid();
    const hasLeft = useHasLeft();

    // Next keeps a left page alive (hidden): once the account is made, Back shows an empty form, without the password.
    useLayoutEffect(() => {
        if (!leaving)
            return;

        return function forgetThisVisit() {
            setLeaving(false);
            reset();
        };
    }, [leaving, reset]);

    async function signUp(values: SignUpValues) {
        const { data, failure } = await authRequest((fetchOptions) => authClient.signUp.email(values, fetchOptions));

        if (failure) {
            const isTakenEmail = failure.code !== undefined && EMAIL_TAKEN_CODES.includes(failure.code);

            setTakenEmail(isTakenEmail ? values.email : null);
            setError('root', { message: authErrorMessage(failure) });

            return;
        }

        // An inbox that had its codes for this hour gets none: the next page then offers to send one, and says how long to wait.
        if (data && 'isCodeSent' in data && data.isCodeSent === false)
            forgetPendingEmail();
        else
            rememberPendingEmail(values.email);

        // The reader may have gone on to another page meanwhile.
        if (hasLeft())
            reset();
        else
            setLeaving(true);

        router.push('/verify-email?from=sign-up');
    }

    return (
        <form noValidate method="post" onSubmit={handleSubmit(signUp, sayInvalid)} className="flex flex-col gap-6">
            {errors.root?.message && (
                <FormAlert
                    lead="Couldn’t create your account."
                    message={errors.root.message}
                    attempt={attempt}
                    action={
                        takenEmail && (
                            <span className="flex flex-wrap gap-x-6">
                                <TextLink href="/sign-in" standalone className="text-ui" onClick={() => rememberSignInEmail(takenEmail)}>
                                    Sign In
                                </TextLink>
                                <TextLink href="/forgot-password" standalone className="text-ui" onClick={() => rememberSignInEmail(takenEmail)}>
                                    Reset Password
                                </TextLink>
                            </span>
                        )
                    }
                />
            )}

            <TextField aria-required id="name" label="Name" autoComplete="name" error={errors.name?.message} {...register('name')} />
            <EmailField error={errors.email?.message} {...register('email')} />
            <PasswordField
                aria-required
                id="password"
                label="Password"
                hint={NEW_PASSWORD_HINT}
                autoComplete="new-password"
                error={errors.password?.message}
                {...register('password')}
            />

            <SubmitButton pending={isSubmitting || leaving} pendingLabel="Creating Your Account…">
                Create Account
            </SubmitButton>
        </form>
    );
}
