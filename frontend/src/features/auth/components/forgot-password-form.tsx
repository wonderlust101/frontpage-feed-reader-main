'use client';

// The result is the same whether or not the address has an account, so the page never reveals who is signed up.
// The reset link must be absolute: Better Auth resolves relative ones against the API's domain.

import { RESET_TOKEN_MINUTES } from '@frontpage/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useLayoutEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod/mini';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormNotice } from '@/components/ui/form-notice';
import { SubmitButton } from '@/components/ui/submit-button';
import { useHasLeft } from '@/lib/hooks/use-has-left';
import { ACCOUNT_PAGE } from '@/lib/routes';
import { authClient } from '../auth-client';
import { authRequest } from '../auth-request';
import { readLinkedEmail, readSignInEmail, rememberSignInEmail } from '../email-storage';
import { authErrorMessage } from '../auth-errors';
import { FORGOT_PASSWORD_HEADINGS } from '../headings';
import { useAuthFrameLinks, useAuthHeading, type FrameLinks } from '../hooks/use-auth-step';
import { useFormErrors } from '../hooks/use-form-errors';
import { useSayInvalid } from '../hooks/use-say-invalid';
import { emailSchema } from '../schemas';
import { EmailField } from './email-field';

type EmailValues = z.infer<typeof emailSchema>;

// A signed-in reader comes from Account's password form, and goes back there.
const SIGNED_IN_LINKS: FrameLinks = {
    switchLink: { prompt: 'Remembered it?', label: 'Back to Account', href: ACCOUNT_PAGE },
    guestLink: false,
};

export function ForgotPasswordForm() {
    const [sentTo, setSentTo] = useState<string | null>(null);
    const [changingEmail, setChangingEmail] = useState(false);
    const { data: session } = authClient.useSession();
    const knownEmail = session?.user.email;

    const {
        register,
        handleSubmit,
        setError,
        setFocus,
        setValue,
        getValues,
        formState,
    } = useForm<EmailValues>({ resolver: zodResolver(emailSchema), defaultValues: { email: '' }, reValidateMode: 'onChange' });
    const { isSubmitting } = formState;
    const { errors, attempt } = useFormErrors(formState);
    const sayInvalid = useSayInvalid();
    const hasLeft = useHasLeft();

    useAuthHeading(sentTo ? FORGOT_PASSWORD_HEADINGS.sent : null);
    useAuthFrameLinks(session ? SIGNED_IN_LINKS : null);

    useEffect(() => {
        const email = readLinkedEmail() ?? readSignInEmail() ?? knownEmail;

        if (email && !getValues('email'))
            setValue('email', email);
    }, [knownEmail, getValues, setValue]);

    useEffect(() => {
        if (changingEmail && !sentTo)
            setFocus('email', { shouldSelect: true });
    }, [changingEmail, sentTo, setFocus]);

    // Next keeps a left page alive (hidden), and by the next visit the link it speaks of may be used or over.
    useLayoutEffect(() => {
        return function forgetThisVisit() {
            setSentTo(null);
            setChangingEmail(false);
        };
    }, []);

    async function requestLink({ email }: EmailValues) {
        const redirectTo = `${window.location.origin}/reset-password`;
        const { failure } = await authRequest((fetchOptions) => authClient.requestPasswordReset({ email, redirectTo }, fetchOptions));

        if (failure) {
            setError('root', { message: authErrorMessage(failure) });

            return;
        }

        rememberSignInEmail(email);

        if (!hasLeft())
            setSentTo(email);
    }

    function changeEmail() {
        setSentTo(null);
        setChangingEmail(true);
    }

    if (sentTo) {
        return (
            <div className="flex flex-col gap-6">
                <FormNotice icon="newsletter" lead={`Sent to ${sentTo}`} takesFocus>
                    If that address has an account, the link is waiting there now. It works once and lasts {RESET_TOKEN_MINUTES} minutes.
                </FormNotice>
                <p className="text-ui text-ink-2">Nothing after a few minutes? Peek in your spam folder, or try another address.</p>
                <div>
                    <Button variant="secondary" onClick={changeEmail}>
                        Use Another Email
                    </Button>
                </div>
            </div>
        );
    }

    return (
        <form noValidate method="post" onSubmit={handleSubmit(requestLink, sayInvalid)} className="flex flex-col gap-6">
            {errors.root?.message && <FormAlert lead="Couldn’t send the link." message={errors.root.message} attempt={attempt} />}

            <EmailField error={errors.email?.message} {...register('email')} />

            <SubmitButton pending={isSubmitting} pendingLabel="Sending…">
                Send Reset Link
            </SubmitButton>
        </form>
    );
}
