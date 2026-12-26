'use client';

// The reader's name and their sticker. It follows the save, not the typing: the old initials stay until the server agrees.

import { zodResolver } from '@hookform/resolvers/zod';
import type { SessionUser } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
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
import { SESSION_USER_KEY } from '@/lib/query/keys';
import { useFocusFirstField } from '../_hooks/use-focus-first-field';
import { useFocusWhenClosed } from '../_hooks/use-focus-when-closed';
import { LedgerFormRow, LedgerRow } from './ledger-row';
import { NameSticker } from './name-sticker';
import { RowNote } from './row-note';

interface NameRowProps {
    user: SessionUser;
    isOpen: boolean;
    onOpen: () => void;
    onClose: () => void;
}

interface NameFormProps {
    user: SessionUser;
    onSaved: () => void;
    onClose: () => void;
}

export function NameRow({ user, isOpen, onOpen, onClose }: NameRowProps) {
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
                <NameForm user={user} onSaved={showSaved} onClose={onClose} />
            </LedgerFormRow>
        );

    const edit = (
        <Button ref={editButton} variant="secondary" size="grow" aria-expanded={false} onClick={open}>
            Edit Name
        </Button>
    );

    return (
        <LedgerRow label="Name" action={edit}>
            <div className="flex items-center gap-5 @max-[34em]:gap-3">
                <NameSticker initials={initials} replaced={replaced} />
                <div className="min-w-0">
                    <p className="type-headline font-extrabold tracking-[-0.03em]">{user.name}</p>
                    {replaced !== null && <RowNote>Saved just now</RowNote>}
                </div>
            </div>
        </LedgerRow>
    );
}

function NameForm({ user, onSaved, onClose }: NameFormProps) {
    const client = useQueryClient();
    const { announce } = useFeedbackActions();
    const form = useFocusFirstField();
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

        const { failure } = await authRequest((fetchOptions) => authClient.updateUser({ name }, fetchOptions));

        if (failure?.status === 401) {
            endSession();

            return;
        }

        if (failure) {
            setError('name', { message: authErrorMessage(failure) }, { shouldFocus: true });

            return;
        }

        client.setQueryData<SessionUser>(SESSION_USER_KEY, { ...user, name });
        announce(`Name saved. You’re now ${name}.`);
        onSaved();
    }

    // A second press, or Enter, while the first save is on its way sends nothing.
    function submit(event: SubmitEvent<HTMLFormElement>) {
        if (isSubmitting)
            event.preventDefault();
        else
            void handleSubmit(save)(event);
    }

    return (
        <form ref={form} noValidate method="post" onSubmit={submit} onKeyDown={(event) => event.key === 'Escape' && onClose()} className="grid gap-4">
            <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4">
                <NameSticker initials={initialsOf(user.name, user.email)} />
                <TextField
                    aria-required
                    id="account-name"
                    label="Name"
                    autoComplete="name"
                    className="mt-3 [&>label]:sr-only"
                    error={errors.name?.message}
                    {...register('name', { onChange: () => setIsUnchanged(false) })}
                />
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                {/* As wide as "Save Name", so "Saving…" moves nothing. */}
                <Button type="submit" size="grow" aria-busy={isSubmitting || undefined} className="min-w-[8em] justify-center">
                    {isSubmitting ? 'Saving…' : 'Save Name'}
                </Button>
                <Button variant="quiet" onClick={onClose}>
                    Discard
                </Button>
                {/* Always there, so nothing moves when it shows. */}
                <StatusPill className={isUnsaved || isUnchanged ? '' : 'invisible'}>{isUnchanged ? 'Nothing to save' : 'Not saved yet'}</StatusPill>
            </div>
        </form>
    );
}
