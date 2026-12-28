'use client';

import type { SessionUser } from '@frontpage/shared';
import { VerifyEmailNotice } from '@/features/auth/components/verify-email-notice';
import { useSessionUser } from '@/features/auth/hooks/use-session-user';

// The reminder, until the reader is verified: changing the email does that without loading the page again. Apart from
// VerifyEmailNotice, which /design-system draws with no query cache.
export function ReaderVerifyNotice({ user }: { user: SessionUser }) {
    return useSessionUser(user).emailVerified ? null : <VerifyEmailNotice userId={user.id} />;
}
