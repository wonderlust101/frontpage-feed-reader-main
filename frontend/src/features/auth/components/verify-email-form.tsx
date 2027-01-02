'use client';

// The code step shows only when a code is known to be on its way (sent from this tab, or the code email's link names the
// address). Otherwise a signed-in reader has one sent to their account's address, and anybody else first gives one.

import type { Route } from 'next';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore, type ComponentProps, type MouseEvent } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod/mini';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormSkeleton } from '@/components/ui/form-skeleton';
import { SubmitButton } from '@/components/ui/submit-button';
import { loadPage } from '@/lib/full-page-load';
import { subscribeToNothing, useIsHydrated } from '@/lib/hooks/use-is-hydrated';
import { ACCOUNT_PAGE, CHANGE_EMAIL_HREF, READER_HOME, WELCOME_PAGE } from '@/lib/routes';
import { authClient, sendVerificationCode } from '../auth-client';
import { forgetPendingEmail, readLinkedEmail, readPendingEmail, rememberPendingEmail } from '../email-storage';
import { authErrorMessage } from '../auth-errors';
import { codeStepHeading, maybeCodeStepHeading, sendCodeHeading, VERIFY_EMAIL_HEADINGS } from '../headings';
import { NO_FRAME_LINKS, useAuthFrameLinks, useAuthHeading, type FrameLinks } from '../hooks/use-auth-step';
import { useFormErrors } from '../hooks/use-form-errors';
import { useSayInvalid } from '../hooks/use-say-invalid';
import { emailSchema } from '../schemas';
import { ChoosePasswordStep } from './choose-password-step';
import { EmailField } from './email-field';
import { VerifyEmailCodeStep } from './verify-email-code-step';

type EmailValues = z.infer<typeof emailSchema>;

type CodeStep = Pick<ComponentProps<typeof VerifyEmailCodeStep>, 'email' | 'heading' | 'accountReady' | 'mayBeConfirmed'>;

interface WayOn { href: Route; links: FrameLinks }

interface EmailStepProps {
    defaultEmail: string;
    focusEmail: boolean;
    onSent: (email: string) => void;
    // For a signed-in reader, whose own address is the only one a code is sent to: it is shown, not asked for.
    onChangeAccountEmail?: () => void;
}

// Where a signed-in reader goes on to, with the right code or by the link that puts it off: a new one to the welcome.
const TO_FRONT_PAGE = wayOn(READER_HOME, 'Do This Later');

const TO_WELCOME = wayOn(WELCOME_PAGE, 'Do This Later');

const TO_ACCOUNT = wayOn(ACCOUNT_PAGE, 'Back to Account');

// A skeleton shows until storage and the session are read, so neither step flashes before the other.
export function VerifyEmailForm() {
    const { data: session, isPending } = authClient.useSession();
    // Signed out, it asks again on each return to the tab, from the inbox say: only the first answer is waited for, or the
    // form would go, with what is typed in it.
    const [isSessionKnown, setSessionKnown] = useState(false);

    if (!isPending && !isSessionKnown)
        setSessionKnown(true);

    const mounted = useIsHydrated();
    // sessionStorage has no change events in a tab.
    const storedEmail = useSyncExternalStore(subscribeToNothing, readPendingEmail, () => null);
    const linkedEmail = useSyncExternalStore(subscribeToNothing, readLinkedEmail, () => null);
    const { href, links } = useSyncExternalStore(subscribeToNothing, readWayOn, () => TO_FRONT_PAGE);
    const [sentTo, setSentTo] = useState<string | null>(null);
    const [changingEmail, setChangingEmail] = useState(false);
    // Once confirmed in a browser that didn't sign up: what saves the new password.
    const [needsPassword, setNeedsPassword] = useState<{ email: string; token: string } | null>(null);
    // The code step as it was when its code worked, kept until the next page shows: confirming empties the storage and
    // changes the session, which would bring the email step back meanwhile.
    const [confirmed, setConfirmed] = useState<CodeStep | null>(null);
    const signedIn = Boolean(session);
    const codeSentTo = changingEmail ? null : (sentTo ?? storedEmail ?? linkedEmail);
    // The code email's own link, or a reader known to be unconfirmed.
    const wasSent = codeSentTo === linkedEmail || (signedIn && !session?.user.emailVerified);
    const codeHeading = useMemo(() => (wasSent ? codeStepHeading : maybeCodeStepHeading)(codeSentTo ?? ''), [wasSent, codeSentTo]);

    useAuthFrameLinks(needsPassword ? NO_FRAME_LINKS : signedIn ? links : null);

    // Next keeps a left page alive (hidden), so this visit's code is forgotten and the next visit goes by storage alone.
    useLayoutEffect(() => {
        return function forgetThisVisit() {
            setSentTo(null);
            setChangingEmail(false);
            setNeedsPassword(null);
            setConfirmed(null);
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

    // First: confirming signs the reader in, and the session is read again meanwhile.
    if (needsPassword)
        return <ChoosePasswordStep {...needsPassword} doneHref={href} />;

    if (!confirmed && (!mounted || !isSessionKnown))
        return <FormSkeleton fields={1} />;

    // Only a sign-up leads on to the welcome: to anybody else the account isn't news.
    const accountReady = signedIn && sentTo === null && href === WELCOME_PAGE;
    const step = confirmed ?? (codeSentTo && { email: codeSentTo, heading: codeHeading, accountReady, mayBeConfirmed: !wasSent });

    if (step)
        return (
            <VerifyEmailCodeStep
                {...step}
                doneHref={href}
                onChangeEmail={changeEmail}
                onConfirmed={() => setConfirmed(step)}
                onNeedsPassword={(token) => setNeedsPassword({ email: step.email, token })}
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
