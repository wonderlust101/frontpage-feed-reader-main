'use client';

import type { SessionUser } from '@frontpage/shared';
import { useSessionUser } from '@/features/auth/hooks/use-session-user';
import { EmailRow } from './email-row';

export function AccountLedger({ user }: { user: SessionUser }) {
    const { email, emailVerified } = useSessionUser(user);

    return <EmailRow email={email} emailVerified={emailVerified} />;
}
