'use client';

// The reader's name and their sticker. It follows the save, not the typing: the old initials stay until the server agrees.

import { zodResolver } from '@hookform/resolvers/zod';
import type { SessionUser } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod/mini';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { Button } from '@/components/ui/button';
import { StatusPill } from '@/components/ui/status-pill';
import { TextField } from '@/components/ui/text-field';
import { authClient } from '@/features/auth/auth-client';
import { authErrorMessage } from '@/features/auth/auth-errors';
import { authRequest } from '@/features/auth/auth-request';
import { useFormErrors } from '@/features/auth/hooks/use-form-errors';
import { initialsOf } from '@/features/auth/initials';
import { nameSchema } from '@/features/auth/schemas';
import { endSession } from '@/lib/full-page-load';
import { sessionUserKey } from '@/lib/query/keys';
import { useFocusWhenClosed } from '../_hooks/use-focus-when-closed';
import { useHasLeft } from '../_hooks/use-has-left';
import { useSayError } from '../_hooks/use-say-error';
import { LedgerForm } from './ledger-form';
import { LedgerFormRow, LedgerRow, type OpenableRowProps } from './ledger-row';
import { NameSticker } from './name-sticker';
import { RowNote } from './row-note';

interface NameRowProps extends OpenableRowProps {
    user: SessionUser;
}

interface NameFormProps extends Pick<OpenableRowProps, 'onClose' | 'onSaving'> {
    user: SessionUser;
    onSaved: () => void;
}

export function NameRow({ user, isOpen, isLocked, onOpen, onClose, onSaving }: NameRowProps) {
    // The initials the last save replaced; null until a save, and again once the row is opened.
    const [replaced, setReplaced] = useState<string | null>(null);
    const editButton = useFocusWhenClosed(isOpen);
    const initials = initialsOf(user.name, user.email);

    function open() {
        setReplaced(null);
        onOpen();
    }

    function showSaved() {
        setReplaced(initials);
        onClose();
    }

    if (isOpen)
        return (
            <LedgerFormRow label="Name">
                <NameForm user={user} onSaved={showSaved} onClose={onClose} onSaving={onSaving} />
            </LedgerFormRow>
        );

    const edit = (
        <Button ref={editButton} variant="secondary" size="grow" aria-disabled={isLocked || undefined} onClick={isLocked ? undefined : open}>
            Edit Name
        </Button>
    );

    return (
        <LedgerRow label="Name" action={edit}>
            <div className="flex items-center gap-5 @max-[34em]:gap-3 @max-[14em]:flex-col @max-[14em]:items-start">
                <NameSticker initials={initials} replaced={replaced} />
                <div className="min-w-0">
                    <p className="type-headline font-extrabold tracking-[-0.03em]">{user.name}</p>
                    {replaced !== null && <RowNote>Saved just now</RowNote>}
                </div>
            </div>
        </LedgerRow>
    );
}

function NameForm({ user, onSaved, onClose, onSaving }: NameFormProps) {
    const client = useQueryClient();
    const { announce, show } = useFeedbackActions();
    const hasLeft = useHasLeft();
    const sayError = useSayError();
    const [isUnchanged, setIsUnchanged] = useState(false);
    const { register, handleSubmit, setError, control, formState } = useForm<z.infer<typeof nameSchema>>({
        resolver: zodResolver(nameSchema),
        defaultValues: { name: user.name },
        reValidateMode: 'onChange',
    });
    const { isSubmitting } = formState;
    const { errors } = useFormErrors(formState);
    const savedName = user.name.trim();
    const isUnsaved = useWatch({ control, name: 'name' }).trim() !== savedName;

    async function save({ name }: z.infer<typeof nameSchema>) {
        if (name === savedName) {
            setIsUnchanged(true);
            announce('Nothing to save');

            return;
        }

        onSaving(true);

        const { failure } = await authRequest((fetchOptions) => authClient.updateUser({ name }, fetchOptions));

        onSaving(false);

        if (failure?.status === 401) {
            endSession();

            return;
        }

        if (failure) {
            const message = authErrorMessage(failure);

            if (hasLeft()) {
                show({ tone: 'error', lead: 'Couldn’t save your name', message });

                return;
            }

            sayError('name', message);
            setError('name', { message }, { shouldFocus: true });

            return;
        }

        client.setQueryData<SessionUser>(sessionUserKey(user.id), { ...user, name });
        announce(`Name saved. You’re now ${name}.`);
        onSaved();
    }

    return (
        <LedgerForm
            isBusy={isSubmitting}
            submitLabel="Save Name"
            closeLabel="Discard"
            // Always there, so nothing moves when it shows.
            note={<StatusPill className={isUnsaved || isUnchanged ? '' : 'invisible'}>{isUnchanged ? 'Nothing to save' : 'Not saved yet'}</StatusPill>}
            className="gap-4"
            onSubmit={handleSubmit(save, (invalid) => sayError('name', invalid.name?.message))}
            onClose={onClose}
        >
            {/* Under 14em (large text on a phone) the sticker goes above, or the field would hold two letters. */}
            <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4 @max-[14em]:grid-cols-[minmax(0,1fr)]">
                <NameSticker initials={initialsOf(user.name, user.email)} />
                <TextField
                    aria-required
                    id="account-name"
                    label="Name"
                    autoComplete="name"
                    className="mt-3 @max-[14em]:mt-0 [&>label]:sr-only"
                    error={errors.name?.message}
                    {...register('name', { onChange: () => setIsUnchanged(false) })}
                    readOnly={isSubmitting}
                />
            </div>
        </LedgerForm>
    );
}
