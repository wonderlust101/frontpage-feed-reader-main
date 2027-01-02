'use client';

// Changing the email, in two steps: the new address and the password, then the code sent there. Step 1 stays on the page,
// out of use, so the address is still in it on the way back; its password goes as soon as the code is sent.

import { zodResolver } from '@hookform/resolvers/zod';
import type { SessionUser } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useForm, type FieldErrors } from 'react-hook-form';
import type { z } from 'zod/mini';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { FormAlert } from '@/components/ui/form-alert';
import { PasswordField } from '@/components/ui/password-field';
import { TextField } from '@/components/ui/text-field';
import { TextLink } from '@/components/ui/text-link';
import { authClient } from '@/features/auth/auth-client';
import { authErrorMessage } from '@/features/auth/auth-errors';
import { authRequest } from '@/features/auth/auth-request';
import { forgetEmailChange, forgetPendingEmail, isNewCodeRemembered, rememberEmailChange, takeSignInEmail } from '@/features/auth/email-storage';
import { useFormErrors } from '@/features/auth/hooks/use-form-errors';
import { savedHere } from '@/features/auth/hooks/use-session-user';
import { changeEmailSchema, INVALID_EMAIL_MESSAGE } from '@/features/auth/schemas';
import { endSession } from '@/lib/full-page-load';
import { sessionUserKey } from '@/lib/query/keys';
import { useHasLeft } from '@/lib/hooks/use-has-left';
import { useSayError } from '../_hooks/use-say-error';
import { EmailCodeForm } from './email-code-form';
import { LedgerForm } from './ledger-form';
import type { OpenableRowProps } from './ledger-row';

type EmailValues = z.infer<typeof changeEmailSchema>;

// `focus`: the field that takes the focus when the reader comes back to step 1. `isResumed`: the form opened on the code,
// so no step 1 was on screen for it to replace.
type Step = { name: 'ask'; focus?: keyof EmailValues } | { name: 'code'; email: string; isNewCode: boolean; isResumed?: true };

interface EmailFormProps extends Pick<OpenableRowProps, 'onClose' | 'onSaving'> {
    user: SessionUser;
    // Where a code is on its way to, as the form opens. undefined: not known yet, while the page the server drew comes alive.
    codeSentTo: string | null | undefined;
    // What was typed in New email the last time, and where to leave it: the row keeps it while the form is closed.
    draft: string;
    onDraft: (email: string) => void;
    onChanged: (email: string) => void;
}

// The answers about one field, said under it; any other is an alert.
const FIELD_OF_ERROR: Record<string, keyof EmailValues> = {
    INVALID_PASSWORD: 'password',
    EMAIL_UNCHANGED: 'newEmail',
    INVALID_EMAIL: 'newEmail',
    EMAIL_IN_USE: 'newEmail',
};

// Each field's longest error has its room kept from the start (account.css), so none moves what is below.
const LONGEST_ERROR = {
    newEmail: { '--longest-error': `"${INVALID_EMAIL_MESSAGE}"` },
    password: { '--longest-error': `"${authErrorMessage({ status: 400, code: 'INVALID_PASSWORD' })}"` },
};

export function EmailForm({ user, codeSentTo, draft, onDraft, onChanged, onClose, onSaving }: EmailFormProps) {
    const askStep = useRef<HTMLDivElement>(null);
    const client = useQueryClient();
    const { show } = useFeedbackActions();
    const hasLeft = useHasLeft();
    const sayError = useSayError();
    const [step, setStep] = useState<Step>(() => openingStep(codeSentTo));
    const [isOpeningKnown, setIsOpeningKnown] = useState(codeSentTo !== undefined);
    const { register, handleSubmit, setError, setValue, getValues, clearErrors, resetField, reset, formState } = useForm<EmailValues>({
        resolver: zodResolver(changeEmailSchema),
        defaultValues: { newEmail: draft, password: '' },
        reValidateMode: 'onChange',
    });
    const { isSubmitting } = formState;
    const { errors, attempt } = useFormErrors(formState);

    // Once: from here on the steps go by what the reader does, not by what is remembered meanwhile.
    if (!isOpeningKnown && codeSentTo !== undefined) {
        setIsOpeningKnown(true);
        setStep(openingStep(codeSentTo));
    }

    // Closed for another row, say. A finished or cancelled change has emptied the field by then.
    useEffect(() => () => onDraft(getValues('newEmail')), [getValues, onDraft]);

    // Not the form library's setFocus: it waits a tick, and a phone only opens its keyboard for a focus within the tap.
    useLayoutEffect(() => {
        if (step.name !== 'ask' || !step.focus)
            return;

        const field = askStep.current?.querySelector<HTMLInputElement>(`[name="${step.focus}"]`);

        field?.focus();
        field?.select();
    }, [step]);

    // The email has changed, whether or not the page was left meanwhile. From the reader as last saved: a name may have been
    // saved since this form opened. Above sendCode: below it, the React Compiler skips this component, and lint doesn't say so.
    function finish(email: string) {
        client.setQueryData<SessionUser>(sessionUserKey(user.id), (saved = user) => savedHere(saved, { email, emailVerified: true }));
        forgetEmailChange();
        // An unfinished verification of the old address.
        forgetPendingEmail();
        // Or signing in would fill in the old address.
        takeSignInEmail();
        setValue('newEmail', '');
        onChanged(email);
    }

    async function sendCode({ newEmail, password }: EmailValues) {
        // As the server stores it. One variable, not written out in the call: the library's types don't know `password`.
        const body = { newEmail: newEmail.toLowerCase(), password };

        onSaving(true);

        const { failure } = await authRequest((fetchOptions) => authClient.emailOtp.requestEmailChange(body, fetchOptions), user.id);

        onSaving(false);

        if (failure?.status === 401) {
            endSession();

            return;
        }

        // Theirs already, though the page shows another: an earlier code had worked, and its answer was lost.
        if (failure?.code === 'EMAIL_UNCHANGED' && body.newEmail !== user.email.toLowerCase()) {
            finish(body.newEmail);

            return;
        }

        if (failure) {
            const field = FIELD_OF_ERROR[failure.code ?? ''] ?? 'root';
            const message = authErrorMessage(failure);

            if (hasLeft()) {
                show({ tone: 'error', lead: 'Couldn’t change your email', message });

                return;
            }

            // Only a wrong password is emptied, as in the password row.
            if (field === 'password')
                resetField('password');

            sayError(field, message);
            setError(field, { message }, { shouldFocus: true });

            return;
        }

        // Coming back to step 1 always says where to: a code was sent before this one.
        const isNewCode = step.name === 'ask' && step.focus !== undefined;

        // Even if the page was left meanwhile: coming back opens on the code.
        rememberEmailChange(user.id, body.newEmail, isNewCode);
        // A fresh form for the way back. keepFieldsRef: without it the library waits for `register` to run again, which the
        // React Compiler skips, and the fields would stop working.
        reset({ newEmail, password: '' }, { keepFieldsRef: true });
        setStep({ name: 'code', email: body.newEmail, isNewCode });
    }

    // The first field with an error is the one that gets the focus.
    function sayInvalid(invalid: FieldErrors<EmailValues>) {
        const first = invalid.newEmail ? 'newEmail' : 'password';

        sayError(first, invalid[first]?.message);
    }

    // `error`: what was wrong with the address.
    function askAgain(focus: keyof EmailValues, error?: string) {
        forgetEmailChange();

        // Opened on the code, this form never saw the address typed.
        if (step.name === 'code' && step.isResumed)
            setValue('newEmail', step.email);

        setStep({ name: 'ask', focus });

        if (error)
            setError('newEmail', { message: error });
    }

    function cancel() {
        forgetEmailChange();
        setValue('newEmail', '');
        onClose();
    }

    return (
        <div className="email-steps">
            {/* First on the page: opened on the code, both steps ask for the focus, and the last one keeps it. */}
            <div ref={askStep} inert={step.name === 'code'} data-step="ask" className="email-step">
                <LedgerForm
                    isBusy={isSubmitting}
                    submitLabel="Send Code"
                    busyLabel="Sending…"
                    closeLabel="Cancel"
                    className="gap-5"
                    onSubmit={handleSubmit(sendCode, sayInvalid)}
                    onClose={cancel}
                >
                    <div className="flex flex-col gap-5" style={LONGEST_ERROR.newEmail}>
                        {/* So a password manager fills in the right login. */}
                        <input hidden readOnly type="text" autoComplete="username" value={user.email} />
                        {errors.root?.message && <FormAlert lead="Couldn’t send a code." message={errors.root.message} attempt={attempt} />}
                        <TextField
                            aria-required
                            id="new-email"
                            label="New email"
                            hint="We’ll email you a code to make sure it’s yours."
                            type="email"
                            autoComplete="email"
                            autoCapitalize="none"
                            spellCheck={false}
                            error={errors.newEmail?.message}
                            // Step 2's "already in use" comes to a form not sent yet, which the library doesn't check while typing.
                            {...register('newEmail', { onChange: () => errors.newEmail && clearErrors('newEmail') })}
                            readOnly={isSubmitting}
                        />
                        <div className="flex flex-col gap-1" style={LONGEST_ERROR.password}>
                            <PasswordField
                                aria-required
                                id="email-password"
                                label="Current password"
                                hint={step.name === 'ask' && step.focus === 'password' ? 'Enter your password and we’ll send a new code.' : 'Just checking it’s really you.'}
                                autoComplete="current-password"
                                error={errors.password?.message}
                                {...register('password')}
                                readOnly={isSubmitting}
                            />
                            <p>
                                <TextLink href="/forgot-password" standalone className="text-ui">
                                    Forgot Your Current Password?
                                </TextLink>
                            </p>
                        </div>
                    </div>
                </LedgerForm>
            </div>
            {step.name === 'code' && (
                <div data-step="code" data-resumed={step.isResumed} className="email-step">
                    <EmailCodeForm
                        user={user}
                        email={step.email}
                        isNewCode={step.isNewCode}
                        onChanged={finish}
                        onAskAgain={askAgain}
                        onHide={onClose}
                        onClose={cancel}
                        onSaving={onSaving}
                    />
                </div>
            )}
        </div>
    );
}

// Back from their inbox: straight to the code.
function openingStep(codeSentTo: string | null | undefined): Step {
    return codeSentTo ? { name: 'code', email: codeSentTo, isNewCode: isNewCodeRemembered(), isResumed: true } : { name: 'ask' };
}
