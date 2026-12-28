// Whether the reader still has the "Verify your email" notice to close: it goes before anything the app brings up by itself.

import type { SessionUser } from '@frontpage/shared';
import { skipToken, useQuery } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { isVerifyDismissedInBrowser } from '@/features/auth/verify-dismissed';
import { sessionUserKey } from '@/lib/query/keys';
import { useTourState } from '../_lib/tour-store';

export function useVerifyDue(): boolean {
    const verifyFor = useTourState((state) => state.verifyFor);
    // Only what this tab has saved, never asked for: changing the email in Settings verifies it without a new page load.
    const { data: saved } = useQuery<SessionUser>({ queryKey: sessionUserKey(verifyFor ?? ''), queryFn: skipToken });
    // Read again on every render: nothing tells that a cookie changed.
    const isDismissed = useSyncExternalStore(neverTold, () => verifyFor !== null && isVerifyDismissedInBrowser(verifyFor), () => false);

    return verifyFor !== null && !saved?.emailVerified && !isDismissed;
}

function neverTold(): () => void {
    return () => {};
}
