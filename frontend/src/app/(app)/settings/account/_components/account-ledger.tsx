'use client';

// The Account page's rows, one open at a time. Next keeps a left page alive (hidden), so leaving gives the rows a new key:
// the next visit starts closed, with nothing typed kept and no "just now" from last time.

import type { SessionUser } from '@frontpage/shared';
import { useLayoutEffect, useState } from 'react';
import { useSessionUser } from '@/features/auth/hooks/use-session-user';
import { EmailRow } from './email-row';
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

    function rowProps(row: RowName): OpenableRowProps {
        return {
            isOpen: openRow === row,
            isLocked: isSaving,
            onOpen: () => setOpenRow(row),
            onClose: () => setOpenRow(null),
            onSaving: setIsSaving,
        };
    }

    return (
        <>
            <NameRow user={reader} {...rowProps('name')} />
            <EmailRow email={reader.email} emailVerified={reader.emailVerified} />
            <PasswordRow email={reader.email} {...rowProps('password')} />
        </>
    );
}
