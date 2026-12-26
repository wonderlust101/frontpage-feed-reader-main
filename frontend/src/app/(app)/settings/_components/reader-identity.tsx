'use client';

import type { SessionUser } from '@frontpage/shared';
import { useSessionUser } from '@/features/auth/hooks/use-session-user';
import { SheetIdentityView } from './identity-sheet';

// The sheet's reader with the name as last saved.
export function ReaderIdentity({ user }: { user: SessionUser }) {
    const { name, email } = useSessionUser(user);

    return <SheetIdentityView name={name} email={email} />;
}
