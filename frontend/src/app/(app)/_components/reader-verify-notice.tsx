'use client';

import type { SessionUser } from '@frontpage/shared';
import { VerifyEmailNotice } from '@/features/auth/components/verify-email-notice';
import { useSessionUser } from '@/features/auth/hooks/use-session-user';
import type { ReactNode } from 'react';

// The reminder, until the reader is verified: changing the email does that without loading the page again. Apart from
// VerifyEmailNotice, which /design-system draws with no query cache. `next`: what takes its place then, or once it is closed.
export function ReaderVerifyNotice({ user, next }: { user: SessionUser; next?: ReactNode }) {
    return useSessionUser(user).emailVerified ? next : <VerifyEmailNotice userId={user.id} next={next} />;
}
