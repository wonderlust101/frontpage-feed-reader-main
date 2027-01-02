'use client';

// The reader's password. The form is drawn only while its row is open, so nothing typed outlives it. Signing out other
// devices is on by default, in case the old password leaked.

import { zodResolver } from '@hookform/resolvers/zod';
import type { SessionUser } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, type FieldErrors } from 'react-hook-form';
import type { z } from 'zod/mini';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { FormAlert } from '@/components/ui/form-alert';
import { PasswordField } from '@/components/ui/password-field';
import { TextLink } from '@/components/ui/text-link';
import { authClient } from '@/features/auth/auth-client';
import { authErrorMessage } from '@/features/auth/auth-errors';
import { authRequest } from '@/features/auth/auth-request';
import { useFormErrors } from '@/features/auth/hooks/use-form-errors';
import { changePasswordSchema, NEW_PASSWORD_HINT } from '@/features/auth/schemas';
import { endSession } from '@/lib/full-page-load';
import { useFocusWhenClosed } from '../_hooks/use-focus-when-closed';
import { useHasLeft } from '@/lib/hooks/use-has-left';
import { useSayError } from '../_hooks/use-say-error';
import { markSignedOut } from '../_lib/devices-query';
import { LedgerForm } from './ledger-form';
import { LedgerFormRow, LedgerRow, type OpenableRowProps } from './ledger-row';
import { RowNote } from './row-note';

type PasswordValues = z.infer<typeof changePasswordSchema>;

type Reader = Pick<SessionUser, 'id' | 'email'>;

interface PasswordRowProps extends OpenableRowProps {
    user: Reader;
}

interface PasswordFormProps extends Pick<OpenableRowProps, 'onClose' | 'onSaving'> {
    user: Reader;
    onChanged: (signedOutOthers: boolean) => void;
}

export function PasswordRow({ user, isOpen, isLocked, onOpen, onClose, onSaving }: PasswordRowProps) {
    // What the last change did; null until one, and again once the row is opened.
    const [changed, setChanged] = useState<{ signedOutOthers: boolean } | null>(null);
    const openButton = useFocusWhenClosed(isOpen);

    function open() {
        setChanged(null);
        onOpen();
    }

    function showChanged(signedOutOthers: boolean) {
        setChanged({ signedOutOthers });
        onClose();
    }

    if (isOpen)
        return (
            <LedgerFormRow label="Password">
                <PasswordForm user={user} onChanged={showChanged} onClose={onClose} onSaving={onSaving} />
            </LedgerFormRow>
        );

    const change = (
        <Button ref={openButton} variant="secondary" size="grow" aria-disabled={isLocked || undefined} onClick={isLocked ? undefined : open}>
            Change Password
        </Button>
    );

    return (
        <LedgerRow label="Password" action={change}>
            {changed ? (
                <RowNote>{changed.signedOutOthers ? 'Changed just now. Other devices are signed out.' : 'Changed just now'}</RowNote>
            ) : (
                <p className="text-ui text-ink-2">You’ll need your current one to change it.</p>
            )}
        </LedgerRow>
    );
}

function PasswordForm({ user, onChanged, onClose, onSaving }: PasswordFormProps) {
    const client = useQueryClient();
    const { announce, show } = useFeedbackActions();
    const hasLeft = useHasLeft();
    const sayError = useSayError();
    const { register, handleSubmit, setError, resetField, formState } = useForm<PasswordValues>({
        resolver: zodResolver(changePasswordSchema),
        defaultValues: { currentPassword: '', newPassword: '', revokeOtherSessions: true },
        reValidateMode: 'onChange',
    });
    const { isSubmitting } = formState;
    const { errors, attempt } = useFormErrors(formState);

    async function change(values: PasswordValues) {
        onSaving(true);

        const { failure } = await authRequest((fetchOptions) => authClient.changePassword(values, fetchOptions), user.id);

        onSaving(false);

        if (failure?.status === 401) {
            endSession();

            return;
        }

        if (failure) {
            const field = failure.code === 'INVALID_PASSWORD' ? 'currentPassword' : 'root';
            const message = authErrorMessage(failure);

            if (hasLeft()) {
                show({ tone: 'error', lead: 'Couldn’t change your password', message });

                return;
            }

            // Only a wrong password is emptied: the rest wasn't the mistake, and the form's inputs go when it closes.
            if (field === 'currentPassword')
                resetField('currentPassword');

            sayError(field, message);
            setError(field, { message }, { shouldFocus: true });

            return;
        }

        if (values.revokeOtherSessions)
            markSignedOut(client, 'others');

        announce(values.revokeOtherSessions ? 'Password changed. Other devices are signed out.' : 'Password changed.');
        onChanged(values.revokeOtherSessions);
    }

    // The first field with an error is the one that gets the focus.
    function sayInvalid(invalid: FieldErrors<PasswordValues>) {
        const first = invalid.currentPassword ? 'currentPassword' : 'newPassword';

        sayError(first, invalid[first]?.message);
    }

    return (
        <LedgerForm
            isBusy={isSubmitting}
            submitLabel="Change Password"
            closeLabel="Cancel"
            className="gap-5"
            onSubmit={handleSubmit(change, sayInvalid)}
            onClose={onClose}
        >
            {/* So a password manager updates the right login. */}
            <input hidden readOnly type="text" autoComplete="username" value={user.email} />
            {errors.root?.message && <FormAlert lead="Couldn’t change your password." message={errors.root.message} attempt={attempt} />}
            <div className="flex flex-col gap-1">
                <PasswordField
                    aria-required
                    id="current-password"
                    label="Current password"
                    autoComplete="current-password"
                    error={errors.currentPassword?.message}
                    {...register('currentPassword')}
                    readOnly={isSubmitting}
                />
                <p>
                    <TextLink href="/forgot-password" standalone className="text-ui">
                        Forgot Your Current Password?
                    </TextLink>
                </p>
            </div>
            <PasswordField
                aria-required
                id="new-password"
                label="New password"
                hint={NEW_PASSWORD_HINT}
                autoComplete="new-password"
                error={errors.newPassword?.message}
                {...register('newPassword')}
                readOnly={isSubmitting}
            />
            <Checkbox
                id="revoke-other-sessions"
                label="Sign out other devices"
                hint="A good idea if someone else might know your old one."
                {...register('revokeOtherSessions')}
                // Its value has been sent, so it waits like the fields; a checkbox can't be read-only.
                aria-disabled={isSubmitting || undefined}
                onClick={(event) => isSubmitting && event.preventDefault()}
            />
        </LedgerForm>
    );
}
