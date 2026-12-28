'use client';

// The code step shows only when a code is known to be on its way (sent from this tab, or the code email's link names the
// address); otherwise the reader first gives an address.

import type { Route } from 'next';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useLayoutEffect, useState, useSyncExternalStore, type MouseEvent } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod/mini';
import { FormAlert } from '@/components/ui/form-alert';
import { FormSkeleton } from '@/components/ui/form-skeleton';
import { SubmitButton } from '@/components/ui/submit-button';
import { loadPage } from '@/lib/full-page-load';
import { ACCOUNT_PAGE, READER_HOME, WELCOME_PAGE } from '@/lib/routes';
import { authClient, sendVerificationCode } from '../auth-client';
import { forgetPendingEmail, readLinkedEmail, readPendingEmail, rememberPendingEmail } from '../email-storage';
import { authErrorMessage } from '../auth-errors';
import { VERIFY_EMAIL_HEADINGS } from '../headings';
import { useAuthFrameLinks, useAuthHeading, type FrameLinks } from '../hooks/use-auth-step';
import { useFormErrors } from '../hooks/use-form-errors';
import { emailSchema } from '../schemas';
import { EmailField } from './email-field';
import { VerifyEmailCodeStep } from './verify-email-code-step';

type EmailValues = z.infer<typeof emailSchema>;

interface WayOn { href: Route; links: FrameLinks }

interface EmailStepProps {
    defaultEmail: string;
    focusEmail: boolean;
    onSent: (email: string) => void;
}

// Where a signed-in reader goes on to, with the right code or by the link that puts it off: a new one to the welcome.
const TO_FRONT_PAGE = wayOn(READER_HOME, 'Do This Later');

const TO_WELCOME = wayOn(WELCOME_PAGE, 'Do This Later');

const TO_ACCOUNT = wayOn(ACCOUNT_PAGE, 'Back to Account');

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
    const { href, links } = useSyncExternalStore(subscribeToNothing, readWayOn, () => TO_FRONT_PAGE);
    const [sentTo, setSentTo] = useState<string | null>(null);
    const [changingEmail, setChangingEmail] = useState(false);
    const signedIn = Boolean(session);

    useAuthFrameLinks(signedIn ? links : null);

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

    if (!mounted || isPending)
        return <FormSkeleton fields={1} />;

    const codeSentTo = changingEmail ? null : (sentTo ?? storedEmail ?? linkedEmail);

    if (codeSentTo)
        return (
            <VerifyEmailCodeStep
                email={codeSentTo}
                accountReady={signedIn && sentTo === null}
                doneHref={href}
                onChangeEmail={() => setChangingEmail(true)}
            />
        );

    return <EmailStep defaultEmail={session?.user.email ?? ''} focusEmail={changingEmail} onSent={handleSent} />;
}

// By where the page was opened from.
function readWayOn(): WayOn {
    const from = new URLSearchParams(window.location.search).get('from');

    if (from === 'settings')
        return TO_ACCOUNT;

    return from === 'sign-up' ? TO_WELCOME : TO_FRONT_PAGE;
}

function wayOn(href: Route, label: string): WayOn {
    // A full load: Next may hold the next page as it was fetched for a guest, and would draw it inside their shell.
    function leave(event: MouseEvent) {
        forgetPendingEmail();

        // A new tab or window is the browser's to open.
        if (event.metaKey || event.ctrlKey || event.shiftKey)
            return;

        event.preventDefault();
        loadPage(href);
    }

    return { href, links: { switchLink: { prompt: 'Not now?', label, href, onClick: leave }, guestLink: false } };
}

// sessionStorage has no change events in a tab; this still reads it safely, and tells whether it runs in the browser yet.
function subscribeToNothing(): () => void {
    return () => {};
}

function EmailStep({ defaultEmail, focusEmail, onSent }: EmailStepProps) {
    const {
        register,
        handleSubmit,
        setError,
        setFocus,
        formState,
    } = useForm<EmailValues>({ resolver: zodResolver(emailSchema), defaultValues: { email: defaultEmail }, reValidateMode: 'onChange' });
    const { isSubmitting } = formState;
    const { errors, attempt } = useFormErrors(formState);

    useAuthHeading(VERIFY_EMAIL_HEADINGS.emailStep);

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
        <form noValidate method="post" onSubmit={handleSubmit(sendCode)} className="flex flex-col gap-6">
            {errors.root?.message && <FormAlert lead="Couldn’t send a code." message={errors.root.message} attempt={attempt} />}
            <EmailField error={errors.email?.message} {...register('email')} />
            <SubmitButton pending={isSubmitting} pendingLabel="Sending…">
                Send Code
            </SubmitButton>
        </form>
    );
}
