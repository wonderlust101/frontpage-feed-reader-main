'use client';

import type { SessionUser } from '@frontpage/shared';
import type { Route } from 'next';
import { AccountMenu } from '@/features/auth/components/account-menu';
import { useSessionUser } from '@/features/auth/hooks/use-session-user';

// The account menu with the name as last saved. Apart from AccountMenu, which /design-system draws with no query cache.
export function ReaderAccountMenu({ user, settingsHref }: { user: SessionUser; settingsHref: Route }) {
    return <AccountMenu user={useSessionUser(user)} settingsHref={settingsHref} />;
}
