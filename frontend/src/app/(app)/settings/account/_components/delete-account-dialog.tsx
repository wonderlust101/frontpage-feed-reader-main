'use client';

// Asks for the password, deletes the account and says so in the same place. An open dialog hides the rest of the page from
// screen readers, the app's announcer too, so what they need to hear is said in here.

import { zodResolver } from '@hookform/resolvers/zod';
import type { SessionUser } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffectEvent, useId, useLayoutEffect, useRef, useState, type SubmitEvent, type SyntheticEvent } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod/mini';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { ACTION_BUTTON, ACTION_ROW } from '@/components/ui/action-row';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { PasswordField } from '@/components/ui/password-field';
import { TextLink } from '@/components/ui/text-link';
import { authClient } from '@/features/auth/auth-client';
import { authErrorMessage } from '@/features/auth/auth-errors';
import { authRequest } from '@/features/auth/auth-request';
import { useFormErrors } from '@/features/auth/hooks/use-form-errors';
import { initialsOf } from '@/features/auth/initials';
import { deleteAccountSchema } from '@/features/auth/schemas';
import { endSession, loadPage } from '@/lib/full-page-load';
import { holdEndingSession } from '@/lib/query/client';
import { EmailText } from '../../_components/email-text';
import { InitialsDecal } from '../../_components/initials-decal';
import { useHasLeft } from '../_hooks/use-has-left';
import { BusyLabel } from './busy-label';

type DeleteAccountValues = z.infer<typeof deleteAccountSchema>;

type Phase = 'asking' | 'deleting' | 'deleted';

interface DeleteAccountDialogProps {
    user: SessionUser;
    // After its closing animation: the moment to take it, and the password in it, off the page.
    onClosed: () => void;
}

const NOTHING_DELETED = 'Nothing was deleted.';
const WRONG_PASSWORD = 'That’s not your password. Try again.';

export function DeleteAccountDialog({ user, onClosed }: DeleteAccountDialogProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const cancelRef = useRef<HTMLButtonElement>(null);
    const askRef = useRef<HTMLFormElement>(null);
    const doneRef = useRef<HTMLHeadingElement>(null);
    const askId = useId();
    const whyId = useId();
    const doneId = useId();
    const client = useQueryClient();
    const { show } = useFeedbackActions();
    const hasLeft = useHasLeft();
    const [isDeleted, setIsDeleted] = useState(false);
    const { register, handleSubmit, setError, resetField, formState } = useForm<DeleteAccountValues>({
        resolver: zodResolver(deleteAccountSchema),
        defaultValues: { password: '' },
    });
    const { errors, attempt } = useFormErrors(formState);
    const initials = initialsOf(user.name, user.email);
    let phase: Phase = formState.isSubmitting ? 'deleting' : 'asking';

    if (isDeleted)
        phase = 'deleted';

    const isAsking = phase === 'asking';

    // Cancel is focused by hand: the browser would pick the first control, and React's autoFocus does nothing in a dialog.
    // Closed on the way out, or a page left open behind the next one would block it.
    useLayoutEffect(() => {
        const dialog = dialogRef.current;

        dialog?.showModal();
        cancelRef.current?.focus();

        return () => dialog?.close();
    }, []);

    // Once out of sight: emptied at once, the field would be seen to lose its dots.
    const clearQuestion = useEffectEvent(async (question: HTMLFormElement) => {
        await motionEnd(question);
        resetField('password');

        // Its spinner would turn unseen for as long as the dialog is open.
        for (const animation of question.getAnimations({ subtree: true }))
            animation.cancel();
    });

    // Left from here by the Back button, the app would go on showing a reader who is gone.
    useLayoutEffect(() => {
        if (!isDeleted)
            return;

        doneRef.current?.focus();

        if (askRef.current)
            void clearQuestion(askRef.current);

        return () => loadPage('/');
    }, [isDeleted]);

    async function deleteAccount(values: DeleteAccountValues) {
        // From here, not from the answer: the account can be gone, and the lists signed out, before that arrives.
        const letSessionEnd = holdEndingSession(client);
        const { failure } = await authRequest((fetchOptions) => authClient.deleteUser(values, fetchOptions), user.id);

        if (!failure) {
            if (hasLeft())
                loadPage('/');
            else
                setIsDeleted(true);

            return;
        }

        letSessionEnd();

        if (failure.status === 401) {
            endSession();

            return;
        }

        const isWrongPassword = failure.code === 'INVALID_PASSWORD' || failure.code === 'PASSWORD_TOO_LONG';
        const message = isWrongPassword ? WRONG_PASSWORD : authErrorMessage(failure);
        // With no answer the account may be gone, so nothing is promised.
        const isKept = !isWrongPassword && failure.status !== 0;

        if (hasLeft()) {
            show({ tone: 'error', lead: 'Couldn’t delete your account', message: isKept ? `${NOTHING_DELETED} ${message}` : message });
        } else if (isWrongPassword) {
            resetField('password');
            setError('password', { message }, { shouldFocus: true });
        } else {
            setError('root', { type: isKept ? 'kept' : 'unknown', message });
        }
    }

    function submit(event: SubmitEvent<HTMLFormElement>) {
        if (isAsking)
            void handleSubmit(deleteAccount)(event);
        else
            event.preventDefault();
    }

    // Escape. Browsers that know closedby don't ask while it is deleting.
    function cancel(event: SyntheticEvent) {
        if (!isAsking)
            event.preventDefault();

        if (phase === 'deleted')
            loadPage('/');
    }

    async function finishClosing(dialog: HTMLDialogElement) {
        await motionEnd(dialog);

        // Open: React's development mode closes and reopens it as it mounts. Off the page: the row opened a new one.
        if (!dialog.open && dialog.isConnected)
            onClosed();
    }

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby={isDeleted ? doneId : askId}
            // Read out as it opens: Cancel has the focus, which is past the sentence.
            aria-describedby={isDeleted ? undefined : whyId}
            data-phase={phase}
            data-failed={errors.root ? true : undefined}
            // preventDefault on cancel isn't enough: Chrome and Firefox close it on the third Escape.
            closedby={phase === 'deleting' ? 'none' : undefined}
            onCancel={cancel}
            onClose={(event) => void finishClosing(event.currentTarget)}
            className="delete-account pop-dialog m-auto rounded-stage border-[1.5px] border-ink bg-ground text-ink shadow-slab backdrop:bg-on-field/45"
        >
            <div className="delete-account-body">
                <div className="delete-account-who">
                    <span aria-hidden="true" className="delete-account-sticker">
                        <span className="delete-account-slot" />
                        <span className="delete-account-decal">
                            <span className="delete-account-shade">
                                <InitialsDecal initials={initials} />
                            </span>
                            <span className="delete-account-face">
                                <InitialsDecal initials={initials} />
                            </span>
                        </span>
                    </span>
                    <div inert={isDeleted} className="delete-account-name">
                        <p className="type-title font-bold">{user.name}</p>
                        <p className="text-meta text-ink-2">
                            <EmailText email={user.email} />
                        </p>
                    </div>
                </div>
                <div className="delete-account-say grid grid-cols-[minmax(0,1fr)]">
                    {/* Once deleted it stays unseen, so the dialog keeps its height. */}
                    <form ref={askRef} noValidate method="post" inert={isDeleted} onSubmit={submit} className="delete-account-ask col-start-1 row-start-1">
                        <h2 id={askId} className="type-headline">
                            Delete Your Account?
                        </h2>
                        <div className="mt-3 grid grid-cols-[minmax(0,1fr)] text-ui">
                            <p id={whyId} className="delete-account-why col-start-1 row-start-1 text-ink-2">
                                We’ll delete your name, email, feeds and categories, and forget what you’ve read. <span className="inline-block">You can’t undo this.</span>
                            </p>
                            {/* Keyed by its try: the same words twice running are read out again. */}
                            {errors.root && (
                                <p key={attempt} role="alert" className="delete-account-failed col-start-1 row-start-1 flex items-start gap-[0.4rem] text-error">
                                    <Icon name="error" size="inline" className="mt-[0.2em]" />
                                    <span>
                                        {errors.root.type === 'kept' && <strong>{NOTHING_DELETED} </strong>}
                                        {errors.root.message}
                                    </span>
                                </p>
                            )}
                        </div>
                        {/* So a password manager fills the right login. */}
                        <input hidden readOnly type="text" autoComplete="username" value={user.email} />
                        <PasswordField
                            aria-required
                            id="delete-password"
                            label="Password"
                            hint={(
                                <span className="grid grid-cols-[minmax(0,1fr)]">
                                    <span className="col-start-1 row-start-1">Just checking it’s really you.</span>
                                    {/* Room for the message, on small screens a line longer: the dialog keeps its size. */}
                                    <span aria-hidden="true" className="invisible col-start-1 row-start-1 pl-[1.375rem] font-semibold text-pretty">
                                        {WRONG_PASSWORD}
                                    </span>
                                </span>
                            )}
                            autoComplete="current-password"
                            className="mt-6"
                            error={errors.password && <span key={attempt} role="alert">{errors.password.message}</span>}
                            {...register('password')}
                            readOnly={!isAsking}
                        />
                        <p className="mt-1">
                            <TextLink
                                href="/forgot-password"
                                standalone
                                className="text-ui"
                                aria-disabled={!isAsking || undefined}
                                onClick={(event) => !isAsking && event.preventDefault()}
                            >
                                Forgot Your Password?
                            </TextLink>
                        </p>
                        <div className={`mt-6 ${ACTION_ROW}`}>
                            <Button type="submit" variant="destructive" className={ACTION_BUTTON} aria-busy={!isAsking || undefined}>
                                <BusyLabel isBusy={!isAsking} label="Delete Account" busyLabel="Deleting…" />
                            </Button>
                            <Button
                                ref={cancelRef}
                                variant="secondary"
                                className={ACTION_BUTTON}
                                aria-disabled={!isAsking || undefined}
                                onClick={() => isAsking && dialogRef.current?.close()}
                            >
                                Cancel
                            </Button>
                        </div>
                    </form>
                    {isDeleted && (
                        <div className="delete-account-done col-start-1 row-start-1 flex flex-col">
                            <h2 ref={doneRef} id={doneId} tabIndex={-1} className="type-headline">
                                Your Account Was Deleted
                            </h2>
                            <p className="mt-3 text-ui text-ink-2">
                                Your feeds and categories are gone too, and we’ve forgotten what you read. Thanks for reading with us.
                            </p>
                            <div className={`mt-auto ${ACTION_ROW}`}>
                                <Button className={ACTION_BUTTON} onClick={() => loadPage('/')}>
                                    Go to Homepage
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
            <p role="status" className="sr-only">
                {phase === 'deleting' && 'Deleting…'}
            </p>
        </dialog>
    );
}

// One cut short has ended too.
function motionEnd(node: Element) {
    return Promise.allSettled(node.getAnimations().map((animation) => animation.finished));
}
