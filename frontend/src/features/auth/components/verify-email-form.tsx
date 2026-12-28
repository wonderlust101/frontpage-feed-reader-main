'use client';

// The code step shows only when a code is known to be on its way (sent from this tab, or the code email's link names the
// address). Otherwise a signed-in reader has one sent to their account's address, and anybody else first gives one.

import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod/mini';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormSkeleton } from '@/components/ui/form-skeleton';
import { SubmitButton } from '@/components/ui/submit-button';
import { loadPage } from '@/lib/full-page-load';
import { ACCOUNT_PAGE, CHANGE_EMAIL_HREF, READER_HOME } from '@/lib/routes';
import { authClient, sendVerificationCode } from '../auth-client';
import { forgetPendingEmail, readLinkedEmail, readPendingEmail, rememberPendingEmail } from '../email-storage';
import { authErrorMessage } from '../auth-errors';
import { sendCodeHeading, VERIFY_EMAIL_HEADINGS } from '../headings';
import { useAuthFrameLinks, useAuthHeading, type FrameLinks } from '../hooks/use-auth-step';
import { useFormErrors } from '../hooks/use-form-errors';
import { useSayInvalid } from '../hooks/use-say-invalid';
import { emailSchema } from '../schemas';
import { EmailField } from './email-field';
import { VerifyEmailCodeStep } from './verify-email-code-step';

type EmailValues = z.infer<typeof emailSchema>;

interface EmailStepProps {
    defaultEmail: string;
    focusEmail: boolean;
    onSent: (email: string) => void;
    // For a signed-in reader, whose own address is the only one a code is sent to: it is shown, not asked for.
    onChangeAccountEmail?: () => void;
}

const SIGNED_IN_LINKS: FrameLinks = {
    switchLink: { prompt: 'Not now?', label: 'Do This Later', href: READER_HOME, onClick: forgetPendingEmail },
    guestLink: false,
};

// Opened from Settings › Account (`?from=settings`), the ways out go back there.
const FROM_SETTINGS_LINKS: FrameLinks = {
    switchLink: { prompt: 'Not now?', label: 'Back to Account', href: ACCOUNT_PAGE, onClick: forgetPendingEmail },
    guestLink: false,
};

// A skeleton shows until storage and the session are read, so neither step flashes before the other.
export function VerifyEmailForm() {
    const { data: session, isPending } = authClient.useSession();
    const mounted = useSyncExternalStore(
        subscribeToNothing,
        () => true,
        () => false,
    );
    const storedEmail = useSyncExternalStore(subscribeToNothing, readPendingEmail, () => null);
    const linkedEmail = useSyncExternalStore(subscribeToNothing, readLinkedEmail, () => null);
    const isFromSettings = useSyncExternalStore(subscribeToNothing, () => new URLSearchParams(window.location.search).get('from') === 'settings', () => false);
    const [sentTo, setSentTo] = useState<string | null>(null);
    const [changingEmail, setChangingEmail] = useState(false);
    const signedIn = Boolean(session);

    useAuthFrameLinks(signedIn ? (isFromSettings ? FROM_SETTINGS_LINKS : SIGNED_IN_LINKS) : null);

    // Next keeps a left page alive (hidden), so this visit's code is forgotten and the next visit goes by storage alone.
    useLayoutEffect(() => {
        return function forgetThisVisit() {
            setSentTo(null);
            setChangingEmail(false);
        };
    }, []);

    function handleSent(address: string) {
        rememberPendingEmail(address);
        setSentTo(address);
        setChangingEmail(false);
    }

    // Signed in, another address is a change to the account, made in Settings. A full load: Next may hold pages fetched while
    // signed out.
    function changeEmail() {
        if (!signedIn) {
            setChangingEmail(true);

            return;
        }

        forgetPendingEmail();
        loadPage(CHANGE_EMAIL_HREF);
    }

    if (!mounted || isPending)
        return <FormSkeleton fields={1} />;

    const codeSentTo = changingEmail ? null : (sentTo ?? storedEmail ?? linkedEmail);

    if (codeSentTo)
        return (
            <VerifyEmailCodeStep
                email={codeSentTo}
                accountReady={signedIn && sentTo === null}
                doneHref={isFromSettings ? ACCOUNT_PAGE : READER_HOME}
                onChangeEmail={changeEmail}
            />
        );

    return (
        <EmailStep
            key={session?.user.email}
            defaultEmail={session?.user.email ?? ''}
            focusEmail={changingEmail}
            onSent={handleSent}
            onChangeAccountEmail={signedIn ? changeEmail : undefined}
        />
    );
}

// sessionStorage has no change events in a tab; this still reads it safely, and tells whether it runs in the browser yet.
function subscribeToNothing(): () => void {
    return () => {};
}

function EmailStep({ defaultEmail, focusEmail, onSent, onChangeAccountEmail }: EmailStepProps) {
    const {
        register,
        handleSubmit,
        setError,
        setFocus,
        formState,
    } = useForm<EmailValues>({ resolver: zodResolver(emailSchema), defaultValues: { email: defaultEmail }, reValidateMode: 'onChange' });
    const { isSubmitting } = formState;
    const { errors, attempt } = useFormErrors(formState);
    const sayInvalid = useSayInvalid();

    useAuthHeading(onChangeAccountEmail ? sendCodeHeading(defaultEmail) : VERIFY_EMAIL_HEADINGS.emailStep);

    useEffect(() => {
        if (focusEmail)
            setFocus('email', { shouldSelect: true });
    }, [focusEmail, setFocus]);

    async function sendCode({ email }: EmailValues) {
        const { failure } = await sendVerificationCode(email);

        if (failure) {
            setError('root', { message: authErrorMessage(failure) });

            return;
        }

        onSent(email);
    }

    return (
        <form noValidate method="post" onSubmit={handleSubmit(sendCode, sayInvalid)} className="flex flex-col gap-6">
            {errors.root?.message && <FormAlert lead="Couldn’t send a code." message={errors.root.message} attempt={attempt} />}
            {!onChangeAccountEmail && <EmailField error={errors.email?.message} {...register('email')} />}
            <SubmitButton pending={isSubmitting} pendingLabel="Sending…">
                Send Code
            </SubmitButton>
            {onChangeAccountEmail && (
                <div>
                    <Button variant="quiet" onClick={onChangeAccountEmail}>
                        Use a Different Email
                    </Button>
                </div>
            )}
        </form>
    );
}
