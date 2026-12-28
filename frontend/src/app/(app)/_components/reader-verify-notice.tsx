'use client';

import type { SessionUser } from '@frontpage/shared';
import { useEffect, useState, type ReactNode } from 'react';
import { VerifyEmailNotice } from '@/features/auth/components/verify-email-notice';
import { useSessionUser } from '@/features/auth/hooks/use-session-user';
import { useDueHint } from '../_hooks/use-due-hint';
import { useTourState, useTourStore } from '../_lib/tour-store';

// The reminder, until the reader is verified: changing the email does that without loading the page again. Apart from
// VerifyEmailNotice, which /design-system draws with no query cache. `next`: what stands there before it, and once it is closed.
export function ReaderVerifyNotice({ user, next }: { user: SessionUser; next?: ReactNode }) {
    const { emailVerified } = useSessionUser(user);
    const due = useDueHint({ page: 'front-page' });
    const store = useTourStore();
    const wasUp = useTourState((state) => state.verifyNotice === 'up');
    const [isClosed, setIsClosed] = useState(false);
    // Take the Tour leaves it where it is.
    const isUp = !emailVerified && !isClosed && (due === 'verify' || (due === 'tour' && wasUp));

    useEffect(() => {
        if (isUp)
            store.setState({ verifyNotice: 'up' });
    }, [isUp, store]);

    return isUp ? <VerifyEmailNotice userId={user.id} onClosed={() => setIsClosed(true)} /> : next;
}
