// Account's live line on Settings' home. An unverified email is verified from the Account page, which the tile opens.

import type { SessionUser } from '@frontpage/shared';
import { Icon } from '@/components/ui/icon';

export function AccountStatus({ emailVerified }: Pick<SessionUser, 'emailVerified'>) {
    if (emailVerified)
        return <span>Email verified</span>;

    return (
        <span className="font-semibold text-warning">
            <Icon name="info" size="inline" className="mr-1.5 inline-block align-[-0.15em]" />
            Email not verified
        </span>
    );
}
