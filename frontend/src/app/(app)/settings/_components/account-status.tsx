'use client';

// Account's live line on Settings' home. An unverified email is verified from the Account page, which the tile opens.

import type { SessionUser } from '@frontpage/shared';
import { Icon } from '@/components/ui/icon';
import { useSessionUser } from '@/features/auth/hooks/use-session-user';

export function AccountStatus({ user }: { user: SessionUser }) {
    if (useSessionUser(user).emailVerified)
        return <span>Email confirmed</span>;

    return (
        <span className="font-semibold text-warning">
            <Icon name="info" size="inline" className="mr-1.5 inline-block align-[-0.15em]" />
            Email not confirmed
        </span>
    );
}
