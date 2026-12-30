'use client';

// The reader's email: whether it is verified, and the form that changes it (email-form.tsx), drawn only while the row is open.

import type { SessionUser } from '@frontpage/shared';
import Link from 'next/link';
import { useState } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { Button, buttonClassName } from '@/components/ui/button';
import { EmailText } from '../../_components/email-text';
import { useFocusWhenClosed } from '../_hooks/use-focus-when-closed';
import { EmailForm } from './email-form';
import { LedgerFormRow, LedgerRow, type OpenableRowProps } from './ledger-row';
import { RowNote } from './row-note';

interface EmailRowProps extends OpenableRowProps {
    user: SessionUser;
    // Where a code is on its way to (email-form.tsx).
    codeSentTo: string | null | undefined;
}

export function EmailRow({ user, codeSentTo, isOpen, isLocked, onOpen, onClose, onSaving }: EmailRowProps) {
    // Until the row is opened again.
    const [isChanged, setIsChanged] = useState(false);
    const [draft, setDraft] = useState('');
    const { announce } = useFeedbackActions();
    const openButton = useFocusWhenClosed(isOpen);

    function open() {
        setIsChanged(false);
        onOpen();
    }

    function showChanged(email: string) {
        setIsChanged(true);
        announce(`Email changed to ${email}.`);
        onClose();
    }

    if (isOpen)
        return (
            <LedgerFormRow label="Email">
                <EmailForm user={user} codeSentTo={codeSentTo} draft={draft} onDraft={setDraft} onChanged={showChanged} onClose={onClose} onSaving={onSaving} />
            </LedgerFormRow>
        );

    const change = (
        <Button ref={openButton} variant="secondary" size="grow" aria-disabled={isLocked || undefined} onClick={isLocked ? undefined : open}>
            Change Email
        </Button>
    );

    const verifyOrChange = (
        <div className="ledger-pair @max-[34em]:*:px-2">
            <Link href="/verify-email?from=settings" className={buttonClassName('secondary', '', 'grow')}>
                Confirm Email
            </Link>
            {change}
        </div>
    );

    return (
        <LedgerRow
            label="Email"
            action={user.emailVerified ? change : verifyOrChange}
            hint={!user.emailVerified && 'Confirm it so we can reach you, like when you forget your password.'}
        >
            <p className="text-ui break-words">
                <EmailText email={user.email} />
            </p>
            {user.emailVerified ? <RowNote>{isChanged ? 'Changed just now' : 'Email confirmed'}</RowNote> : <RowNote tone="warning">Not confirmed</RowNote>}
            {codeSentTo && <p className="mt-0.5 text-meta font-semibold text-ink-2">{`Code sent to ${codeSentTo}`}</p>}
        </LedgerRow>
    );
}
