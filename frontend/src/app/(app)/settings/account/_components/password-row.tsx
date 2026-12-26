'use client';

// The reader's password. The form is drawn only while its row is open, so nothing typed outlives it. Signing out other
// devices is on by default, in case the old password leaked.

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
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
import { LedgerForm } from './ledger-form';
import { LedgerFormRow, LedgerRow } from './ledger-row';
import { RowNote } from './row-note';

type PasswordValues = z.infer<typeof changePasswordSchema>;

interface PasswordRowProps {
    isOpen: boolean;
    onOpen: () => void;
    onClose: () => void;
}

interface PasswordFormProps {
    onChanged: () => void;
    onClose: () => void;
}

export function PasswordRow({ isOpen, onOpen, onClose }: PasswordRowProps) {
    const [isChanged, setIsChanged] = useState(false);
    const openButton = useFocusWhenClosed(isOpen);

    function open() {
        setIsChanged(false);
        onOpen();
    }

    function showChanged() {
        setIsChanged(true);
        onClose();
    }

    if (isOpen)
        return (
            <LedgerFormRow label="Password" id="password">
                <PasswordForm onChanged={showChanged} onClose={onClose} />
            </LedgerFormRow>
        );

    const change = (
        <Button ref={openButton} variant="secondary" size="grow" aria-expanded={false} onClick={open}>
            Change Password
        </Button>
    );

    return (
        <LedgerRow label="Password" id="password" action={change}>
            <p className="text-ui text-ink-2">You’ll need your current one to change it.</p>
            {isChanged && <RowNote>Changed just now</RowNote>}
        </LedgerRow>
    );
}

function PasswordForm({ onChanged, onClose }: PasswordFormProps) {
    const { announce } = useFeedbackActions();
    const { register, handleSubmit, setError, resetField, formState } = useForm<PasswordValues>({
        resolver: zodResolver(changePasswordSchema),
        defaultValues: { currentPassword: '', newPassword: '', revokeOtherSessions: true },
        reValidateMode: 'onChange',
    });
    const { isSubmitting } = formState;
    const { errors, attempt } = useFormErrors(formState);

    async function change(values: PasswordValues) {
        const { failure } = await authRequest((fetchOptions) => authClient.changePassword(values, fetchOptions));

        if (failure?.status === 401) {
            endSession();

            return;
        }

        if (failure) {
            resetField('currentPassword');
            resetField('newPassword');
            setError(failure.code === 'INVALID_PASSWORD' ? 'currentPassword' : 'root', { message: authErrorMessage(failure) }, { shouldFocus: true });

            return;
        }

        announce(values.revokeOtherSessions ? 'Password changed. Other devices are signed out.' : 'Password changed.');
        onChanged();
    }

    return (
        <LedgerForm isBusy={isSubmitting} onSubmit={handleSubmit(change)} onClose={onClose} className="gap-5">
            {errors.root?.message && <FormAlert lead="Couldn’t change your password." message={errors.root.message} attempt={attempt} />}
            <div className="flex flex-col gap-1">
                <PasswordField
                    aria-required
                    id="current-password"
                    label="Current password"
                    autoComplete="current-password"
                    error={errors.currentPassword?.message}
                    {...register('currentPassword')}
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
            />
            <Checkbox
                id="revoke-other-sessions"
                label="Sign out other devices"
                hint="A good idea if someone else might know your old one."
                {...register('revokeOtherSessions')}
            />
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                {/* As wide as "Change Password", so "Saving…" moves nothing. */}
                <Button type="submit" size="grow" aria-busy={isSubmitting || undefined} className="min-w-[min(100%,11.25em)] justify-center">
                    {isSubmitting ? 'Saving…' : 'Change Password'}
                </Button>
                <Button variant="quiet" onClick={onClose}>
                    Cancel
                </Button>
            </div>
        </LedgerForm>
    );
}
