'use client';

// While a code is being resent the button stays (busy), so focus doesn't drop.

import type { Route } from 'next';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod/mini';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormNotice } from '@/components/ui/form-notice';
import { SubmitButton } from '@/components/ui/submit-button';
import { loadPage } from '@/lib/full-page-load';
import { authClient, sendVerificationCode } from '../auth-client';
import { authRequest } from '../auth-request';
import { forgetPendingEmail, rememberPendingEmail } from '../email-storage';
import { authErrorMessage, CODE_ERRORS, USED_UP_ERRORS } from '../auth-errors';
import type { Heading } from '../headings';
import { useAuthDescriptionId, useAuthHeading } from '../hooks/use-auth-step';
import { useFormErrors } from '../hooks/use-form-errors';
import { useSayInvalid } from '../hooks/use-say-invalid';
import { codeSchema } from '../schemas';
import { CodeField } from './code-field';

type CodeValues = z.input<typeof codeSchema>;

type CheckedCode = z.output<typeof codeSchema>;

interface VerifyEmailCodeStepProps {
    email: string;
    // Memoized or a constant (useAuthHeading).
    heading: Heading;
    accountReady: boolean;
    // Somebody typed the address signed out: it may be unknown, or confirmed already, and then no code is sent.
    mayBeConfirmed: boolean;
    // Where a confirmed reader goes: the front page, the welcome or Settings (verify-email-form.tsx).
    doneHref: Route;
    onChangeEmail: () => void;
    // The right code: `doneHref` loads next.
    onConfirmed: () => void;
    // The right code, in a browser that didn't sign up: the account needs a password, saved with this token.
    onNeedsPassword: (token: string) => void;
}

interface CodeStepNoticeProps {
    error: string | undefined;
    attempt: number;
    resentCount: number;
    // An address that may be confirmed already, so a new code may not come.
    doubtfulEmail: string | null;
    accountReady: boolean;
}

interface ResendCodeProps {
    cooldown: number;
    resending: boolean;
    onResend: () => void;
}

// The "new code sent" notice says "in a minute"; change the two together.
const RESEND_COOLDOWN_SECONDS = 60;

export function VerifyEmailCodeStep(props: VerifyEmailCodeStepProps) {
    const { email, heading, accountReady, mayBeConfirmed, doneHref, onChangeEmail, onConfirmed, onNeedsPassword } = props;
    const descriptionId = useAuthDescriptionId();
    const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);
    const [resending, setResending] = useState(false);
    const [resentCount, setResentCount] = useState(0);
    const [failedResends, setFailedResends] = useState(0);
    // Set once verified: the button stays busy while the reader loads, so the code isn't sent twice.
    const [leaving, setLeaving] = useState(false);
    // What a used-up code was refused with (USED_UP_ERRORS).
    const [usedUp, setUsedUp] = useState<string | null>(null);
    // The right code is called wrong once it has worked: the answer to that try can get lost on a weak connection.
    const [wasCalledWrong, setWasCalledWrong] = useState(false);

    const {
        register,
        handleSubmit,
        setError,
        clearErrors,
        setFocus,
        formState,
    } = useForm<CodeValues, unknown, CheckedCode>({
        resolver: zodResolver(codeSchema),
        defaultValues: { code: '' },
        reValidateMode: 'onChange',
    });
    const { isSubmitting } = formState;
    const { errors, attempt } = useFormErrors(formState, leaving);
    const sayInvalid = useSayInvalid();

    useAuthHeading(heading);

    useEffect(() => {
        setFocus('code');
    }, [setFocus]);

    useEffect(() => {
        if (cooldown === 0)
            return;

        const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);

        return () => clearTimeout(timer);
    }, [cooldown]);

    function refuse(message: string) {
        sayInvalid({ code: { type: 'server', message } });
        setError('code', { message }, { shouldFocus: true });
    }

    async function verify({ code }: CheckedCode) {
        if (usedUp) {
            refuse(usedUp);

            return;
        }

        const { data, failure } = await authRequest((fetchOptions) => authClient.emailOtp.verifyEmail({ email, otp: code }, fetchOptions));

        if (failure) {
            const message = authErrorMessage(failure);

            if (failure.code && USED_UP_ERRORS.includes(failure.code))
                setUsedUp(message);

            if (failure.code === 'INVALID_OTP')
                setWasCalledWrong(true);

            if (failure.code && CODE_ERRORS.includes(failure.code))
                refuse(message);
            else
                setError('root', { message });

            return;
        }

        forgetPendingEmail();

        if (data && 'passwordToken' in data && typeof data.passwordToken === 'string') {
            onNeedsPassword(data.passwordToken);

            return;
        }

        // A full load: Next may hold pages fetched while signed out, and the last reader's hidden pages.
        onConfirmed();
        setLeaving(true);
        loadPage(doneHref);
    }

    async function resend() {
        setResending(true);

        const { failure } = await sendVerificationCode(email);

        setResending(false);

        if (failure) {
            setFailedResends((count) => count + 1);
            setError('root', { message: authErrorMessage(failure) });

            return;
        }

        clearErrors();
        setUsedUp(null);
        rememberPendingEmail(email);
        setResentCount((count) => count + 1);
        setCooldown(RESEND_COOLDOWN_SECONDS);
    }

    const submit = handleSubmit(verify, (invalid) => (usedUp ? refuse(usedUp) : sayInvalid(invalid)));

    function sendWholeCode() {
        if (!isSubmitting && !leaving)
            void submit();
    }

    return (
        <form noValidate method="post" onSubmit={submit} className="flex flex-col gap-6">
            <CodeStepNotice
                error={errors.root?.message}
                attempt={attempt + failedResends}
                resentCount={resentCount}
                doubtfulEmail={mayBeConfirmed || wasCalledWrong ? email : null}
                accountReady={accountReady}
            />

            <CodeField
                id="code"
                error={errors.code?.message}
                attempt={attempt}
                {...register('code')}
                describedBy={descriptionId}
                onWholeCode={sendWholeCode}
            />

            <SubmitButton pending={isSubmitting || leaving} pendingLabel="Checking…">
                Confirm Email
            </SubmitButton>

            <div className="flex flex-col gap-1">
                <p className="text-ui text-ink-2">Didn’t get it? Check your spam folder.</p>
                <div className="flex flex-wrap items-center gap-x-6">
                    <ResendCode cooldown={cooldown} resending={resending} onResend={resend} />
                    <Button variant="quiet" onClick={onChangeEmail}>
                        Use a Different Email
                    </Button>
                </div>
            </div>
        </form>
    );
}

// One message at a time: an error first, then a resent code, then the welcome straight after sign-up.
function CodeStepNotice({ error, attempt, resentCount, doubtfulEmail, accountReady }: CodeStepNoticeProps) {
    if (error)
        return <FormAlert lead="Couldn’t confirm your email." message={error} attempt={attempt} />;

    if (resentCount > 0 && doubtfulEmail) {
        return (
            <FormNotice key={resentCount} icon="newsletter" lead="Check your inbox." takesFocus>
                If {doubtfulEmail} still needs confirming, a new code is on its way. If it’s confirmed already, just sign in.
            </FormNotice>
        );
    }

    if (resentCount > 0) {
        return (
            <FormNotice key={resentCount} icon="newsletter" lead="New code sent." takesFocus>
                Use the code in the newest email. The older ones don’t work anymore. You can send another in a minute.
            </FormNotice>
        );
    }

    if (accountReady) {
        return (
            <FormNotice icon="healthy" lead="Account created.">
                One last step: enter the code we emailed you.
            </FormNotice>
        );
    }

    return null;
}

// The wait is plain text at full contrast; a faded, disabled button would hide it.
function ResendCode({ cooldown, resending, onResend }: ResendCodeProps) {
    if (resending) {
        return (
            <Button variant="quiet" aria-disabled aria-busy>
                Sending a New Code…
            </Button>
        );
    }

    if (cooldown > 0)
        return <span className="inline-flex h-11 items-center text-ui text-ink-2 tabular-nums">Send a New Code in {cooldown}s</span>;

    return (
        <Button variant="quiet" onClick={onResend}>
            Send a New Code
        </Button>
    );
}
