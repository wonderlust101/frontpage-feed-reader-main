'use client';

// The Account page's rows, one open at a time. Next keeps a left page alive (hidden), so its rows go as the reader leaves
// and come back new: nothing typed is kept, no "just now" from last time, and what is open goes by what is true by then.

import type { SessionUser } from '@frontpage/shared';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { readEmailChange } from '@/features/auth/email-storage';
import { useSessionUser } from '@/features/auth/hooks/use-session-user';
import { subscribeToNothing } from '@/lib/hooks/use-is-hydrated';
import { ACCOUNT_PAGE } from '@/lib/routes';
import { EachVisit } from '../../../_components/each-visit';
import { DeleteAccountRow } from './delete-account-row';
import { DevicesRow } from './devices-row';
import { EmailRow } from './email-row';
import { LedgerColumns } from './ledger-columns';
import type { OpenableRowProps } from './ledger-row';
import { NameRow } from './name-row';
import { PasswordRow } from './password-row';

type RowName = 'name' | 'email' | 'password';

interface AccountLedgerProps {
    user: SessionUser;
    // A code for a new email is on its way, by the cookie the server reads (email-storage.ts).
    isCodeWaiting: boolean;
}

export function AccountLedger(props: AccountLedgerProps) {
    return <EachVisit><Rows {...props} /></EachVisit>;
}

function Rows({ user, isCodeWaiting }: AccountLedgerProps) {
    const reader = useSessionUser(user);
    // The address a code was sent to, from sessionStorage, which has no change events in a tab: read again as the page is
    // shown. Not known (undefined) until the page the server drew is live.
    const changingTo = useSyncExternalStore(subscribeToNothing, () => readEmailChange(reader.id), () => undefined);
    // Loaded again while a code waits: open from the first paint, so nothing moves. In a tab that doesn't know the address the
    // form stays, on its first step.
    const [openRow, setOpenRow] = useState<RowName | null>(changingTo === undefined && isCodeWaiting ? 'email' : null);
    const [isSaving, setIsSaving] = useState(false);
    // Ctrl K's "Change Email", "Change Password" and "Delete Account" (lib/routes.ts), which can come while this page is
    // already open. The server opens the row too, so nothing moves as the page comes alive.
    const asked = useSearchParams().get('open');
    const [lastAsked, setLastAsked] = useState<string | null>(null);
    const [isDeleteAsked, setIsDeleteAsked] = useState(false);
    const [hasResumed, setHasResumed] = useState(false);

    if (asked !== lastAsked) {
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
                    <EmailRow user={reader} codeSentTo={changingTo} {...rowProps('email')} />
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
