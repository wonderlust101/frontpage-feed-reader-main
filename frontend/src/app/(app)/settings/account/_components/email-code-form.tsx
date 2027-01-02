'use client';

// Step 2 of changing the email: the code sent to the new address. An answer that got lost is checked before it counts as a
// failure: the email may have changed.

import { zodResolver } from '@hookform/resolvers/zod';
import type { SessionUser } from '@frontpage/shared';
import { useId, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod/mini';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { authClient } from '@/features/auth/auth-client';
import { authErrorMessage, CODE_ERRORS, USED_UP_ERRORS } from '@/features/auth/auth-errors';
import { authRequest } from '@/features/auth/auth-request';
import { CodeField } from '@/features/auth/components/code-field';
import { takeEmailChange } from '@/features/auth/email-storage';
import { codeStepHeading } from '@/features/auth/headings';
import { useFormErrors } from '@/features/auth/hooks/use-form-errors';
import { codeSchema } from '@/features/auth/schemas';
import { endSession } from '@/lib/full-page-load';
import { useButtonAboveKeyboard } from '../_hooks/use-button-above-keyboard';
import { useHasLeft } from '@/lib/hooks/use-has-left';
import { useSayError } from '../_hooks/use-say-error';
import { LedgerForm } from './ledger-form';
import type { OpenableRowProps } from './ledger-row';

type CodeValues = z.input<typeof codeSchema>;

type CheckedCode = z.output<typeof codeSchema>;

interface EmailCodeFormProps extends Pick<OpenableRowProps, 'onClose' | 'onSaving'> {
    user: SessionUser;
    // The new address, in small letters.
    email: string;
    // An earlier code was sent before this one.
    isNewCode: boolean;
    onChanged: (email: string) => void;
    // Back to step 1, to the field that needs the reader; `error` is what was wrong with the address.
    onAskAgain: (focus: 'newEmail' | 'password', error?: string) => void;
    // Closes the row but keeps the code; onClose forgets it.
    onHide: () => void;
}

// Its room is kept under the box from the start (account.css), so no error moves the links below.
const LONGEST_ERROR = authErrorMessage({ status: 400, code: 'INVALID_OTP' });

// Letters. Up to here the sentence takes the three lines account.css keeps for it, on a phone too.
const LONG_ADDRESS = 28;

export function EmailCodeForm({ user, email, isNewCode, onChanged, onAskAgain, onHide, onClose, onSaving }: EmailCodeFormProps) {
    const descriptionId = useId();
    const fields = useRef<HTMLDivElement>(null);
    // What a used-up code was refused with (USED_UP_ERRORS).
    const [usedUp, setUsedUp] = useState<string | null>(null);
    const { show } = useFeedbackActions();
    const hasLeft = useHasLeft();
    const sayError = useSayError();
    const { register, handleSubmit, setError, formState } = useForm<CodeValues, unknown, CheckedCode>({
        resolver: zodResolver(codeSchema),
        defaultValues: { code: '' },
        reValidateMode: 'onChange',
    });
    const { isSubmitting } = formState;
    const { errors, attempt } = useFormErrors(formState);

    useButtonAboveKeyboard(fields);

    function refuse(message: string) {
        sayError('code', message);
        setError('code', { message }, { shouldFocus: true });
    }

    // undefined when the account can't be read, or somebody else is signed in by now.
    async function readCurrentEmail(): Promise<string | undefined> {
        const { data } = await authRequest((fetchOptions) => authClient.getSession(undefined, fetchOptions));

        return data?.user.id === user.id ? data.user.email : undefined;
    }

    async function change({ code }: CheckedCode) {
        if (usedUp) {
            refuse(usedUp);

            return;
        }

        // Most answers use the code up, and a page left or loaded again may never hear which: nothing may open on it by then.
        const putBack = takeEmailChange();

        onSaving(true);

        const { failure } = await authRequest((fetchOptions) => authClient.emailOtp.changeEmail({ newEmail: email, otp: code }, fetchOptions), user.id);

        if (failure?.status === 401) {
            onSaving(false);
            endSession();

            return;
        }

        // No code of its own: no answer, a server error, or a second try refused because the address is already theirs.
        const currentEmail = failure && !failure.code ? await readCurrentEmail() : undefined;

        onSaving(false);

        if (!failure || currentEmail === email) {
            onChanged(email);

            return;
        }

        // The failures that leave the code working: a wrong one was typed, or the account still has its old email. Not after a
        // server error: the library uses the code up before it changes the email.
        if (failure.code === 'INVALID_OTP' || (currentEmail && failure.status < 500))
            putBack();

        const message = authErrorMessage(failure);

        if (hasLeft()) {
            show({ tone: 'error', lead: 'Couldn’t change your email', message });

            return;
        }

        if (failure.code === 'EMAIL_IN_USE') {
            onAskAgain('newEmail', message);

            return;
        }

        if (failure.code && USED_UP_ERRORS.includes(failure.code))
            setUsedUp(message);

        if (failure.code && CODE_ERRORS.includes(failure.code))
            refuse(message);
        else
            setError('root', { message });
    }

    const submit = handleSubmit(change, (invalid) => (usedUp ? refuse(usedUp) : sayError('code', invalid.code?.message)));

    const codeSentence = codeStepHeading(email).description;
    const newCodeSentence = `We sent a new code to ${email}. Older ones don’t work anymore.`;

    function sendWholeCode() {
        if (!isSubmitting)
            void submit();
    }

    return (
        <LedgerForm
            isBusy={isSubmitting}
            submitLabel="Change Email"
            busyLabel="Checking…"
            closeLabel="Cancel"
            className="gap-5"
            onSubmit={submit}
            onClose={onClose}
            onEscape={onHide}
        >
            <div ref={fields} className="flex flex-col gap-5">
                <div className="flex flex-col gap-1">
                    <h3 className="text-title leading-tight font-bold">Confirm Your New Email</h3>
                    {/* Both sentences in one place, the other one unseen, so the box below stands still from one code to the next. */}
                    <div className="grid grid-cols-[minmax(0,1fr)] text-ui [overflow-wrap:anywhere] text-ink-2 *:col-start-1 *:row-start-1">
                        <p id={descriptionId}><Sentence text={isNewCode ? newCodeSentence : codeSentence} email={email} /></p>
                        <p aria-hidden="true" className="invisible">
                            <Sentence text={isNewCode ? codeSentence : newCodeSentence} email={email} />
                        </p>
                    </div>
                </div>
                {errors.root?.message && <FormAlert lead="Couldn’t change your email." message={errors.root.message} attempt={attempt} />}
                <div className="flex flex-col gap-1" style={{ '--longest-error': `"${LONGEST_ERROR}"` }}>
                    <CodeField
                        id="email-change-code"
                        hint="Didn’t get it? Check your spam folder."
                        error={errors.code?.message}
                        attempt={attempt}
                        {...register('code')}
                        describedBy={descriptionId}
                        readOnly={isSubmitting}
                        onWholeCode={sendWholeCode}
                    />
                    <div className="flex flex-wrap items-center gap-x-6">
                        <Button variant="quiet" aria-disabled={isSubmitting || undefined} onClick={isSubmitting ? undefined : () => onAskAgain('password')}>
                            Send a New Code
                        </Button>
                        <Button variant="quiet" aria-disabled={isSubmitting || undefined} onClick={isSubmitting ? undefined : () => onAskAgain('newEmail')}>
                            Use a Different Email
                        </Button>
                    </div>
                </div>
            </div>
        </LedgerForm>
    );
}

// A very long address keeps to one line, or it would push what is below down: its name is cut, its domain stays, and all of
// it is read out. Any other stands in the sentence as it is.
function Sentence({ text, email }: { text: string; email: string }) {
    if (email.length <= LONG_ADDRESS)
        return text;

    const [before, after = ''] = text.split(email);
    const at = email.lastIndexOf('@');

    return (
        <>
            {before}
            <span title={email} className="inline-flex max-w-full align-bottom">
                <span className="truncate">{email.slice(0, at)}</span>
                <span className="max-w-[70%] flex-none truncate">{email.slice(at)}</span>
                {/* The full stop, which would start the next line by itself. */}
                {after.slice(0, 1)}
            </span>
            {after.slice(1)}
        </>
    );
}
