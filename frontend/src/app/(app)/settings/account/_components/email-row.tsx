import type { SessionUser } from '@frontpage/shared';
import Link from 'next/link';
import { buttonClassName } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { LedgerRow } from './ledger-row';

export function EmailRow({ email, emailVerified }: Pick<SessionUser, 'email' | 'emailVerified'>) {
    const verify = (
        <Link href="/verify-email?from=settings" className={buttonClassName('secondary', '', 'grow')}>
            Verify Email
        </Link>
    );

    return (
        <LedgerRow label="Email" action={!emailVerified && verify}>
            <p className="text-ui">{email}</p>
            <p className={`mt-0.5 inline-flex items-center gap-1.5 text-meta font-semibold ${emailVerified ? 'text-success' : 'text-warning'}`}>
                <Icon name={emailVerified ? 'mark-read' : 'info'} size="inline" />
                {emailVerified ? 'Email verified' : 'Not verified'}
            </p>
        </LedgerRow>
    );
}
