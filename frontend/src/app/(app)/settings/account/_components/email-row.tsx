import type { SessionUser } from '@frontpage/shared';
import Link from 'next/link';
import { buttonClassName } from '@/components/ui/button';
import { EmailText } from '../../_components/email-text';
import { LedgerRow } from './ledger-row';
import { RowNote } from './row-note';

export function EmailRow({ email, emailVerified }: Pick<SessionUser, 'email' | 'emailVerified'>) {
    const verify = (
        <Link href="/verify-email?from=settings" className={buttonClassName('secondary', '', 'grow')}>
            Verify Email
        </Link>
    );

    return (
        <LedgerRow label="Email" action={!emailVerified && verify} hint={!emailVerified && 'Verify it so we can reach you for things like password resets.'}>
            <p className="text-ui break-words">
                <EmailText email={email} />
            </p>
            {emailVerified ? <RowNote>Email verified</RowNote> : <RowNote tone="warning">Not verified</RowNote>}
        </LedgerRow>
    );
}
