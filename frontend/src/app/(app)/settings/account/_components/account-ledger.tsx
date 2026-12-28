'use client';

// The Account page's rows, one open at a time. Next keeps a left page alive (hidden), so its rows go as the reader leaves
// and come back new: nothing typed is kept, no "just now" from last time, and what is open goes by what is true by then.

import type { SessionUser } from '@frontpage/shared';
import { useSearchParams } from 'next/navigation';
import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { readEmailChange } from '@/features/auth/email-storage';
import { useSessionUser } from '@/features/auth/hooks/use-session-user';
import { ACCOUNT_PAGE } from '@/lib/routes';
import { DeleteAccountRow } from './delete-account-row';
import { DevicesRow } from './devices-row';
import { EmailRow } from './email-row';
import { LedgerColumns } from './ledger-columns';
import type { OpenableRowProps } from './ledger-row';
import { NameRow } from './name-row';
import { PasswordRow } from './password-row';

type RowName = 'name' | 'email' | 'password';

export function AccountLedger({ user }: { user: SessionUser }) {
    const [isLeft, setIsLeft] = useState(false);

    // Before the browser paints, so nobody sees the page without its rows.
    useLayoutEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- being shown again draws nothing by itself; on the first visit this changes nothing
        setIsLeft(false);

        return () => setIsLeft(true);
    }, []);

    return isLeft ? null : <Rows user={user} />;
}

function Rows({ user }: { user: SessionUser }) {
    const reader = useSessionUser(user);
    const [openRow, setOpenRow] = useState<RowName | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    // Ctrl K's "Change Password" and "Delete Account" (lib/routes.ts), which can come while this page is already open; the
    // email form is asked for by /verify-email.
    const asked = useSearchParams().get('open');
    const [lastAsked, setLastAsked] = useState<string | null>(null);
    const [isDeleteAsked, setIsDeleteAsked] = useState(false);
    // The address a code was sent to. Not known (undefined) until the page the server drew is live.
    const changingTo = useSyncExternalStore(subscribeToNothing, () => readEmailChange(reader.id), () => undefined);
    const [hasResumed, setHasResumed] = useState(false);

    // The email row waits until that is known: which step it opens on depends on it.
    if (asked !== lastAsked && (asked !== 'email' || changingTo !== undefined)) {
        setLastAsked(asked);

        if ((asked === 'email' || asked === 'password') && !isSaving)
            setOpenRow(asked);

        if (asked === 'delete')
            setIsDeleteAsked(true);
    } else if (changingTo !== undefined && !hasResumed) {
        // Back from their inbox. Settled once, even with no code waiting: one sent later mustn't open the row, and from here
        // on what is open is up to the reader.
        setHasResumed(true);

        if (changingTo && !openRow && !isDeleteAsked)
            setOpenRow('email');
    }

    // Used once: a refresh of the cleaned address opens nothing.
    useEffect(() => {
        if (asked === 'email' || asked === 'password' || asked === 'delete')
            window.history.replaceState(null, '', ACCOUNT_PAGE);
    }, [asked]);

    function rowProps(row: RowName): OpenableRowProps {
        return {
            isOpen: openRow === row,
            isLocked: isSaving,
            onOpen: () => {
                // Typing by now: the devices, late, mustn't take the focus away.
                setIsDeleteAsked(false);
                setOpenRow(row);
            },
            onClose: () => setOpenRow(null),
            onSaving: setIsSaving,
        };
    }

    return (
        <LedgerColumns
            first={(
                <>
                    <NameRow user={reader} {...rowProps('name')} />
                    <EmailRow user={reader} {...rowProps('email')} />
                    <PasswordRow user={reader} {...rowProps('password')} />
                </>
            )}
            second={(
                <>
                    <DevicesRow readerId={reader.id} isLocked={isSaving} />
                    <DeleteAccountRow user={reader} isLocked={isSaving} isAsked={isDeleteAsked} onReached={() => setIsDeleteAsked(false)} />
                </>
            )}
        />
    );
}

// sessionStorage has no change events in a tab; it is read again as the page is shown.
function subscribeToNothing(): () => void {
    return () => {};
}
