'use client';

// The Account page's rows, one open at a time. Next keeps a left page alive (hidden), so leaving gives the rows a new key:
// the next visit starts closed, with nothing typed kept and no "just now" from last time.

import type { SessionUser } from '@frontpage/shared';
import { useSearchParams } from 'next/navigation';
import { useEffect, useLayoutEffect, useState } from 'react';
import { useSessionUser } from '@/features/auth/hooks/use-session-user';
import { ACCOUNT_PAGE } from '@/lib/routes';
import { DeleteAccountRow } from './delete-account-row';
import { DevicesRow } from './devices-row';
import { EmailRow } from './email-row';
import { LedgerColumns } from './ledger-columns';
import type { OpenableRowProps } from './ledger-row';
import { NameRow } from './name-row';
import { PasswordRow } from './password-row';

type RowName = 'name' | 'password';

export function AccountLedger({ user }: { user: SessionUser }) {
    const [visit, setVisit] = useState(0);

    useLayoutEffect(() => () => setVisit((count) => count + 1), []);

    return <Rows key={visit} user={user} />;
}

function Rows({ user }: { user: SessionUser }) {
    const reader = useSessionUser(user);
    const [openRow, setOpenRow] = useState<RowName | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    // Ctrl K's "Change Password" and "Delete Account" (lib/routes.ts), which can come while this page is already open.
    const asked = useSearchParams().get('open');
    const [lastAsked, setLastAsked] = useState<string | null>(null);
    const [isDeleteAsked, setIsDeleteAsked] = useState(false);

    if (asked !== lastAsked) {
        setLastAsked(asked);

        if (asked === 'password' && !isSaving)
            setOpenRow('password');

        if (asked === 'delete')
            setIsDeleteAsked(true);
    }

    // Used once: a refresh of the cleaned address opens nothing.
    useEffect(() => {
        if (asked === 'password' || asked === 'delete')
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
                    <EmailRow email={reader.email} emailVerified={reader.emailVerified} />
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
