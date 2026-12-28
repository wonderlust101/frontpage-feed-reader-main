// Whether the reader still has the "Verify your email" notice to close: it goes before anything the app brings up by itself.

import { useSyncExternalStore } from 'react';
import { isVerifyDismissedInBrowser } from '@/features/auth/verify-dismissed';
import { useTourState } from '../_lib/tour-store';

export function useVerifyDue(): boolean {
    const verifyFor = useTourState((state) => state.verifyFor);
    // Read again on every render: nothing tells that a cookie changed.
    const isDismissed = useSyncExternalStore(neverTold, () => verifyFor !== null && isVerifyDismissedInBrowser(verifyFor), () => false);

    return verifyFor !== null && !isDismissed;
}

function neverTold(): () => void {
    return () => {};
}
